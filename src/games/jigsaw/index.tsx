import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { rng } from '../../core/rng';
import { fmtTime } from '../../core/util';
import { picture, PICTURE_KINDS, type PictureKind } from '../../kits/pictures';

interface Piece { id: number; r: number; c: number; x: number; y: number; placed: boolean }
const COUNT: Record<string, number> = { easy: 12, medium: 24, hard: 48, expert: 96 };

/** one edge from (x0,y0) to (x1,y1); s = +1 knob outwards (left of travel), -1 inwards, 0 straight */
function edge(x0: number, y0: number, x1: number, y1: number, s: number, T: number, wob: number) {
  const L = Math.hypot(x1 - x0, y1 - y0), dx = (x1 - x0) / L, dy = (y1 - y0) / L, nx = dy, ny = -dx;
  if (!s) return `L${x1.toFixed(1)} ${y1.toFixed(1)}`;
  const P = (u: number, v: number) => `${(x0 + dx * (u + wob) * L + nx * v * T * s).toFixed(1)} ${(y0 + dy * (u + wob) * L + ny * v * T * s).toFixed(1)}`;
  return `L${P(0.36, 0)}C${P(0.4, 0)} ${P(0.43, 0.25)} ${P(0.39, 0.45)}C${P(0.34, 0.75)} ${P(0.42, 1)} ${P(0.5, 1)}C${P(0.58, 1)} ${P(0.66, 0.75)} ${P(0.61, 0.45)}C${P(0.57, 0.25)} ${P(0.6, 0)} ${P(0.64, 0)}L${x1.toFixed(1)} ${y1.toFixed(1)}`;
}

/** pick rows × cols close to the wanted count for a picture of the given aspect (w / h) */
function grid(count: number, aspect: number) {
  let best: [number, number] = [2, 2], bv = Infinity;
  for (let rows = 2; rows <= 14; rows++) for (let cols = 2; cols <= 16; cols++) {
    const v = Math.abs(rows * cols - count) / count + Math.abs(Math.log((cols / rows) / aspect)) * 1.5;
    if (v < bv) { bv = v; best = [rows, cols]; }
  }
  return best;
}

/** draw an SVG or photo into a canvas of the board size and hand back a JPEG data URL */
async function raster(src: string, w: number, h: number): Promise<string> {
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
  await img.decode();
  const cv = document.createElement('canvas'), k = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(w * k); cv.height = Math.round(h * k);
  const g = cv.getContext('2d')!;
  // cover: crop the photo to the board's aspect
  const ar = w / h, ir = img.naturalWidth / img.naturalHeight;
  let sw = img.naturalWidth, sh = img.naturalHeight, sx = 0, sy = 0;
  if (ir > ar) { sw = sh * ar; sx = (img.naturalWidth - sw) / 2; } else { sh = sw / ar; sy = (img.naturalHeight - sh) / 2; }
  g.drawImage(img, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/jpeg', 0.9);
}

function Jigsaw({ options, seed, sfx, onEnd }: GameProps) {
  const portrait = innerHeight > innerWidth;
  const [photo, setPhoto] = useState<{ url: string; aspect: number } | null>(null);
  const aspect = photo ? photo.aspect : 1;
  const W = portrait ? 720 : 1240, H = portrait ? 1180 : 780;
  const [rows, cols] = useMemo(() => grid(COUNT[options.level] || 24, aspect), [options.level, aspect]);
  // the largest board that still leaves room to lay every piece out beside (or below) it
  let BW = portrait ? 680 : 720;
  for (; BW > 240; BW -= 10) {
    const bh = BW / aspect, need = rows * cols * (BW / cols) * (bh / rows) * 1.5;
    const room = portrait ? (H - bh - 60) * (W - 20) : (W - BW - 70) * (H - 20);
    if (bh <= (portrait ? 700 : H - 40) && room >= need) break;
  }
  const BH = BW / aspect, BX = portrait ? (W - BW) / 2 : 30, BY = portrait ? 24 : (H - BH) / 2;
  const pw = BW / cols, ph = BH / rows, T = Math.min(pw, ph) * 0.24;
  const kind: PictureKind = PICTURE_KINDS.includes(options.picture) ? options.picture : PICTURE_KINDS[Math.abs(seed) % PICTURE_KINDS.length];

  // tab directions and slight wobble, fixed per game
  const shape = useMemo(() => {
    const f = rng({ seed: seed + 11 }).f;
    const Hs = Array.from({ length: rows - 1 }, () => Array.from({ length: cols }, () => [f() < 0.5 ? 1 : -1, (f() - 0.5) * 0.08] as [number, number]));
    const Vs = Array.from({ length: rows }, () => Array.from({ length: cols - 1 }, () => [f() < 0.5 ? 1 : -1, (f() - 0.5) * 0.08] as [number, number]));
    return { Hs, Vs };
  }, [seed, rows, cols]);
  const pathOf = (r: number, c: number) => {
    const { Hs, Vs } = shape;
    const top = r > 0 ? -Hs[r - 1][c][0] : 0, bottom = r < rows - 1 ? Hs[r][c][0] : 0, left = c > 0 ? -Vs[r][c - 1][0] : 0, right = c < cols - 1 ? Vs[r][c][0] : 0;
    const wt = r > 0 ? Hs[r - 1][c][1] : 0, wb = r < rows - 1 ? -Hs[r][c][1] : 0, wl = c > 0 ? -Vs[r][c - 1][1] : 0, wr = c < cols - 1 ? Vs[r][c][1] : 0;
    return `M0 0${edge(0, 0, pw, 0, top, T, wt)}${edge(pw, 0, pw, ph, right, T, wr)}${edge(pw, ph, 0, ph, bottom, T, wb)}${edge(0, ph, 0, 0, left, T, wl)}Z`;
  };

  const [src, setSrc] = useState('');
  useEffect(() => {
    let live = true;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">${picture(kind, seed, 600, 'jg')}</svg>`;
    raster(photo ? photo.url : 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), BW, BH).then((u) => live && setSrc(u)).catch(() => live && setSrc(''));
    return () => { live = false; };
  }, [photo, kind, seed, BW, BH]);

  // lay the pieces out on a loose grid in the tray, in random order
  const scatter = () => {
    const f = rng({ seed: seed + 7 }).f;
    const tx = portrait ? 10 : BX + BW + 40, ty = portrait ? BY + BH + 36 : 10, tw = W - tx - 10, th = H - ty - 10;
    const sx = pw * 1.22, sy = ph * 1.22, per = Math.max(1, Math.floor((tw - pw * 0.3) / sx)), rowsT = Math.max(1, Math.floor((th - ph * 0.3) / sy));
    const order = [...Array(rows * cols).keys()].sort(() => f() - 0.5);
    return order.map((id, k) => {
      const slot = k % (per * rowsT), layer = Math.floor(k / (per * rowsT));
      const x = tx + pw * 0.15 + (slot % per) * sx + (f() - 0.5) * pw * 0.12 + layer * pw * 0.3;
      const y = ty + ph * 0.15 + Math.floor(slot / per) * sy + (f() - 0.5) * ph * 0.12 + layer * ph * 0.3;
      return { id, r: Math.floor(id / cols), c: id % cols, x, y, placed: false };
    });
  };
  const [pieces, setPieces] = useState<Piece[]>(scatter);
  useEffect(() => { setPieces(scatter()); t0.current = Date.now(); }, [rows, cols, photo, W]);
  const t0 = useRef(Date.now());
  const [now, setNow] = useState(Date.now());
  const done = pieces.every((p) => p.placed);
  useEffect(() => { if (done) return; const id = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(id); }, [done]);

  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: number; dx: number; dy: number; el: SVGGElement } | null>(null);
  const toSvg = (e: PointerEvent) => { const m = svgRef.current!.getScreenCTM()!.inverse(); const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m); return [p.x, p.y]; };
  const down = (p: Piece, e: PointerEvent) => {
    if (p.placed || done) return;
    e.stopPropagation();
    const [x, y] = toSvg(e);
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    drag.current = { id: p.id, dx: x - p.x, dy: y - p.y, el: e.currentTarget as SVGGElement };
    setPieces((ps) => [...ps.filter((q) => q.id !== p.id), p]); // bring to front
    sfx.play('tick', 0.4);
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const [x, y] = toSvg(e);
    d.el.setAttribute('transform', `translate(${(x - d.dx).toFixed(1)} ${(y - d.dy).toFixed(1)})`);
  };
  const up = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const [x0, y0] = toSvg(e), x = x0 - d.dx, y = y0 - d.dy;
    setPieces((ps) => {
      const next = ps.map((q) => {
        if (q.id !== d.id) return q;
        const tx = BX + q.c * pw, ty = BY + q.r * ph, snap = Math.min(pw, ph) * 0.28;
        if (Math.abs(x - tx) < snap && Math.abs(y - ty) < snap) { sfx.play('place'); return { ...q, x: tx, y: ty, placed: true }; }
        return { ...q, x: Math.max(-pw / 2, Math.min(W - pw / 2, x)), y: Math.max(-ph / 2, Math.min(H - ph / 2, y)) };
      });
      // placed pieces sit underneath the loose ones
      next.sort((a, b) => Number(b.placed) - Number(a.placed));
      if (next.every((q) => q.placed)) {
        const time = Date.now() - t0.current;
        sfx.play('win');
        setTimeout(() => onEnd({ won: true, time, score: Math.round(time / 1000), lowIsBetter: true, text: `${rows * cols} pieces in ${fmtTime(time)}` }), 900);
      }
      return next;
    });
  };

  const pick = (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => setPhoto({ url, aspect: Math.max(0.6, Math.min(1.7, img.naturalWidth / img.naturalHeight)) });
    img.src = url;
  };
  const placed = pieces.filter((p) => p.placed).length;
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <div class="cg-hud">
        <span>Placed <b>{placed}/{pieces.length}</b></span>
        <span>Time <b>{fmtTime(Math.max(0, (done ? now : Date.now()) - t0.current))}</b></span>
        <button class="btn" onClick={() => fileRef.current?.click()}>Use my photo…</button>
        <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={pick} />
      </div>
      <div class="cg-center">
        <svg ref={svgRef} class="cg-canvas" viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: '100%' }} onPointerMove={move as any} onPointerUp={up as any} onPointerCancel={up as any}>
          <rect x={BX - 6} y={BY - 6} width={BW + 12} height={BH + 12} rx="8" fill="#161b22" stroke="#30363d" stroke-width="2" />
          {src && options.ghost !== false && <image href={src} x={BX} y={BY} width={BW} height={BH} opacity={done ? 1 : 0.16} preserveAspectRatio="none" />}
          {!src && <text x={BX + BW / 2} y={BY + BH / 2} text-anchor="middle" fill="#8b949e" font-size="22">Preparing picture…</text>}
          {src && pieces.map((p) => {
            const d = pathOf(p.r, p.c);
            return (
              <g key={p.id} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`} style={{ cursor: p.placed ? 'default' : 'grab', touchAction: 'none' }} onPointerDown={(e) => down(p, e as any)}>
                <clipPath id={'jc' + p.id}><path d={d} /></clipPath>
                <image href={src} x={-p.c * pw} y={-p.r * ph} width={BW} height={BH} clip-path={`url(#jc${p.id})`} preserveAspectRatio="none" />
                {!done && <path d={d} fill="none" stroke={p.placed ? 'rgba(0,0,0,.25)' : 'rgba(255,255,255,.55)'} stroke-width={p.placed ? 1 : 1.6} />}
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
  Component: Jigsaw,
  options: [
    { key: 'level', label: 'Pieces', type: 'select', default: 'medium', choices: [{ value: 'easy', label: '12' }, { value: 'medium', label: '24' }, { value: 'hard', label: '48' }, { value: 'expert', label: '96' }] },
    { key: 'picture', label: 'Picture', type: 'select', default: 'any', choices: [{ value: 'any', label: 'Surprise me' }, { value: 'hills', label: 'Hills' }, { value: 'mandala', label: 'Mandala' }, { value: 'city', label: 'Night city' }, { value: 'sea', label: 'Seaside' }] },
    { key: 'ghost', label: 'Faint picture on the board', type: 'toggle', default: true },
  ],
  rules: `## Goal
Put the picture back together.

## How to play
Drag pieces onto the board. A piece clicks into place when it is close to its spot. The faint picture on the board helps — switch it off in the options for a harder game.

**Use my photo…** turns any picture on your device into a puzzle. The photo stays on your device: nothing is uploaded.`,
};
export default game;
