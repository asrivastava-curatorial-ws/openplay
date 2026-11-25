/** Drawing helpers shared by the board games: square grids, line grids (Go, Xiangqi),
 *  a layout with a side/bottom panel, and player badges. */
import type { SceneCtx } from '../core/types';
import { C, PCOL, badge, type Item } from '../core/scene';

export interface Layout { W: number; H: number; bx: number; by: number; px: number; py: number; pw: number; ph: number; portrait: boolean }

/** board of size bw×bh plus a panel: to the right in landscape, below in portrait */
export function layout(ctx: SceneCtx, bw: number, bh: number, panel = 280, below = 210): Layout {
  if (ctx.portrait) return { W: Math.max(bw, 600), H: bh + below, bx: Math.max(0, (600 - bw) / 2), by: 0, px: 0, py: bh + 10, pw: Math.max(bw, 600), ph: below - 10, portrait: true };
  return { W: bw + panel, H: Math.max(bh, 420), bx: 0, by: Math.max(0, (420 - bh) / 2), px: bw + 24, py: 0, pw: panel - 24, ph: Math.max(bh, 420), portrait: false };
}

export interface PlayerRow { name: string; active: boolean; extra?: string; col?: string; swatch?: Item | null }

/** player badges stacked in the panel (two columns in portrait) */
export function players(L: Layout, rows: PlayerRow[], title?: string): Item[] {
  const items: Item[] = [];
  let y = L.py + 30;
  if (title) { items.push({ k: 'text', x: L.px + (L.portrait ? L.pw / 2 : 0), y: y, t: title, size: 18, fill: C.muted, anchor: L.portrait ? 'middle' : 'start' }); y += 36; }
  rows.forEach((r, i) => {
    const col = r.col || PCOL[i % PCOL.length];
    let x: number, yy: number;
    if (L.portrait) { const per = rows.length > 2 ? 2 : rows.length; x = L.px + (L.pw / per) * (i % per) + L.pw / per / 2; yy = y + Math.floor(i / per) * 52 + 10; }
    else { x = L.px + 130; yy = y + i * 56 + 10; }
    items.push(...badge(x + 14, yy, r.name, r.active, r.extra || '', col));
    const w = Math.max(90, (r.extra ? `${r.name} · ${r.extra}` : r.name).length * 11 + 26);
    items.push(r.swatch ? { ...r.swatch, x: x + 14 - w / 2 - 20, y: yy } as Item : { k: 'circle', x: x + 14 - w / 2 - 20, y: yy, r: 12, fill: col, stroke: '#0d1117', sw: 2, z: 52 });
  });
  return items;
}

/** a line of info text in the panel */
export function note(L: Layout, line: number, t: string, o: { size?: number; fill?: string } = {}): Item {
  return { k: 'text', x: L.px + (L.portrait ? L.pw / 2 : 0), y: L.py + (L.portrait ? 150 : 250) + line * 30, t, size: o.size ?? 17, fill: o.fill ?? C.muted, anchor: L.portrait ? 'middle' : 'start' };
}

export interface SquaresOpts {
  rows: number; cols: number; cell: number; x: number; y: number;
  light?: string; dark?: string; frame?: string; flip?: boolean; idp?: string;
  hl?: 'dot' | 'soft' | 'none';
  occ?: (i: number) => boolean;
  /** override fill for a square */
  tint?: (i: number) => string | undefined;
  /** frame width around the squares */
  pad?: number;
  coords?: boolean;
}

/** a checkered (or plain, when light===dark) grid of clickable squares with ids `${idp}${i}` */
export function squares(o: SquaresOpts) {
  const pad = o.pad ?? 18, idp = o.idp ?? 's';
  const light = o.light ?? '#ecd9b6', dark = o.dark ?? '#ad7c52';
  const items: Item[] = [{ k: 'rect', x: o.x, y: o.y, w: o.cols * o.cell + pad * 2, h: o.rows * o.cell + pad * 2, r: 12, fill: o.frame ?? '#3b2a1a' }];
  const pos = (i: number) => {
    let r = Math.floor(i / o.cols), c = i % o.cols;
    if (o.flip) { r = o.rows - 1 - r; c = o.cols - 1 - c; }
    return { x: o.x + pad + c * o.cell, y: o.y + pad + r * o.cell };
  };
  for (let i = 0; i < o.rows * o.cols; i++) {
    const { x, y } = pos(i);
    const isLight = (Math.floor(i / o.cols) + (i % o.cols)) % 2 === 0;
    items.push({ k: 'rect', id: idp + i, x, y, w: o.cell, h: o.cell, fill: o.tint?.(i) ?? (isLight ? light : dark), hl: o.hl ?? 'dot', occ: o.occ?.(i), stroke: light === dark ? 'rgba(0,0,0,.25)' : undefined, sw: light === dark ? 1 : undefined });
  }
  if (o.coords) {
    for (let k = 0; k < o.cols; k++) items.push({ k: 'text', x: o.x + pad + k * o.cell + o.cell / 2, y: o.y + pad * 1.6 + o.rows * o.cell, t: 'abcdefghijklmnopqrs'[o.flip ? o.cols - 1 - k : k], size: 13, fill: '#e8d5b0' });
    for (let k = 0; k < o.rows; k++) items.push({ k: 'text', x: o.x + pad / 2, y: o.y + pad + k * o.cell + o.cell / 2 + 5, t: String(o.flip ? k + 1 : o.rows - k), size: 13, fill: '#e8d5b0' });
  }
  return {
    items,
    w: o.cols * o.cell + pad * 2,
    h: o.rows * o.cell + pad * 2,
    /** top-left of a square */
    at: pos,
    /** centre of a square */
    mid: (i: number) => { const p = pos(i); return { x: p.x + o.cell / 2, y: p.y + o.cell / 2 }; },
  };
}

export interface LinesOpts {
  rows: number; cols: number; gap: number; x: number; y: number;
  wood?: string; ink?: string; idp?: string; stars?: number[]; flip?: boolean;
  hl?: 'dot' | 'soft' | 'none'; occ?: (i: number) => boolean;
  /** skip drawing these segments: return true to omit the vertical line between rows r and r+1 at column c */
  gapV?: (r: number, c: number) => boolean;
  pad?: number;
}

/** a grid of lines whose intersections are the playing points (Go, Gomoku, Xiangqi) */
export function lines(o: LinesOpts) {
  const pad = o.pad ?? o.gap * 0.8, idp = o.idp ?? 'p', ink = o.ink ?? '#3a2a14';
  const W = (o.cols - 1) * o.gap + pad * 2, H = (o.rows - 1) * o.gap + pad * 2;
  const items: Item[] = [{ k: 'rect', x: o.x, y: o.y, w: W, h: H, r: 10, fill: o.wood ?? '#dcb36c' }];
  const pos = (i: number) => {
    let r = Math.floor(i / o.cols), c = i % o.cols;
    if (o.flip) { r = o.rows - 1 - r; c = o.cols - 1 - c; }
    return { x: o.x + pad + c * o.gap, y: o.y + pad + r * o.gap };
  };
  for (let r = 0; r < o.rows; r++) items.push({ k: 'line', x: o.x + pad, y: o.y + pad + r * o.gap, x2: o.x + pad + (o.cols - 1) * o.gap, y2: o.y + pad + r * o.gap, stroke: ink, sw: r === 0 || r === o.rows - 1 ? 2.4 : 1.4 });
  for (let c = 0; c < o.cols; c++) {
    for (let r = 0; r < o.rows - 1; r++) {
      if (o.gapV?.(r, c)) continue;
      items.push({ k: 'line', x: o.x + pad + c * o.gap, y: o.y + pad + r * o.gap, x2: o.x + pad + c * o.gap, y2: o.y + pad + (r + 1) * o.gap, stroke: ink, sw: c === 0 || c === o.cols - 1 ? 2.4 : 1.4 });
    }
  }
  for (const s of o.stars || []) { const p = pos(s); items.push({ k: 'circle', x: p.x, y: p.y, r: Math.max(3, o.gap * 0.09), fill: ink }); }
  for (let i = 0; i < o.rows * o.cols; i++) {
    const p = pos(i);
    items.push({ k: 'circle', id: idp + i, x: p.x, y: p.y, r: o.gap * 0.46, fill: 'transparent', hl: o.hl ?? 'dot', occ: o.occ?.(i) });
  }
  return { items, w: W, h: H, at: pos };
}

/** star points for a Go board */
export function goStars(n: number) {
  const pts = n === 19 ? [3, 9, 15] : n === 13 ? [3, 6, 9] : n === 9 ? [2, 4, 6] : n >= 15 ? [3, Math.floor(n / 2), n - 4] : [];
  const out: number[] = [];
  for (const r of pts) for (const c of pts) if (n !== 9 || (r === 4) === (c === 4) || true) out.push(r * n + c);
  return n === 9 ? out.filter((i) => [2 * 9 + 2, 2 * 9 + 6, 4 * 9 + 4, 6 * 9 + 2, 6 * 9 + 6].includes(i)) : out;
}
