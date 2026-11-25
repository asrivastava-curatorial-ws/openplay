/** Declarative scene description shared by all turn-based games.
 *  Games describe *what* is on the table; the SceneView draws it, animates items whose id
 *  stays the same, and turns clicks / drags into legal actions. Coordinates are scene units. */

export type Font = 'mono' | 'sans' | 'serif' | 'cjk' | 'sym' | 'deva';

interface Base {
  id?: string;
  x: number;
  y: number;
  z?: number;
  rot?: number;
  s?: number;
  op?: number;
  /** ids that travel with this item while it is dragged (solitaire stacks) */
  drag?: string[];
  /** no transition for this item */
  still?: boolean;
  /** alias id used when a click/drop on this item is not itself a legal step (e.g. any card in a pile → the pile) */
  tgt?: string;
  /** highlight this item when its tgt alias is a legal next step */
  top?: boolean;
  /** where a newly appearing item flies in from */
  from?: { x: number; y: number };
  /** highlight style when clickable: default outline, 'dot' = centre dot (ring when `occ`), 'soft' = faint, 'none' */
  hl?: 'dot' | 'soft' | 'none';
  occ?: boolean;
  cls?: string;
}

export interface CardItem extends Base { k: 'card'; id: string; v: number | null; dim?: boolean; glow?: string }
export interface RectItem extends Base { k: 'rect'; w: number; h: number; r?: number; fill?: string; stroke?: string; sw?: number; dash?: string }
export interface CircleItem extends Base { k: 'circle'; r: number; fill?: string; stroke?: string; sw?: number; dash?: string }
export interface PolyItem extends Base { k: 'poly'; pts: number[]; fill?: string; stroke?: string; sw?: number }
export interface LineItem extends Base { k: 'line'; x2: number; y2: number; stroke?: string; sw?: number; dash?: string }
export interface PathItem extends Base { k: 'path'; d: string; fill?: string; stroke?: string; sw?: number }
export interface TextItem extends Base {
  k: 'text'; t: string; size?: number; fill?: string; anchor?: 'start' | 'middle' | 'end';
  weight?: number | string; font?: Font; stroke?: string;
}
export interface PieceItem extends Base {
  k: 'piece'; id: string; r: number; fill: string; stroke?: string;
  glyph?: string; gfill?: string; gstroke?: string; font?: Font; gsize?: number;
  shape?: 'disc' | 'stone' | 'marble' | 'shogi' | 'ring' | 'square' | 'pawn' | 'hex' | 'none';
  king?: boolean; flip?: boolean;
}
export interface DieItem extends Base { k: 'die'; v: number; size?: number; fill?: string; pip?: string; held?: boolean }
export interface SvgItem extends Base { k: 'svg'; w: number; h: number; html: string }

export type Item = CardItem | RectItem | CircleItem | PolyItem | LineItem | PathItem | TextItem | PieceItem | DieItem | SvgItem;

export interface Scene {
  w: number;
  h: number;
  bg?: string;
  items: Item[];
  /** short centred message drawn over the table */
  banner?: string;
}

export const CW = 100;
export const CH = 140;

export const TABLE: Record<string, string> = {
  green: '#1d5c3a',
  blue: '#1b3b5c',
  maroon: '#5a2330',
  slate: '#2b313a',
};

export const C = {
  fg: '#e6edf3',
  muted: '#8b949e',
  accent: '#58a6ff',
  green: '#3fb950',
  red: '#f85149',
  gold: '#d29922',
  purple: '#bc8cff',
  orange: '#f0883e',
  line: '#30363d',
  panel: '#161b22',
  bg: '#0d1117',
};

/** player colours used across games */
export const PCOL = ['#e5534b', '#4493f8', '#3fb950', '#e3b341', '#bc8cff', '#f0883e', '#39c5cf', '#db61a2'];

/** position of seat `i` around a table when the viewer sits at the bottom */
export function seatSpot(rel: number, n: number, w: number, h: number) {
  if (n === 2) return rel === 0 ? { x: w / 2, y: h - 80, a: 0 } : { x: w / 2, y: 80, a: 180 };
  const ang = Math.PI / 2 + (rel / n) * Math.PI * 2;
  const rx = w / 2 - 110, ry = h / 2 - 90;
  return { x: w / 2 + Math.cos(ang) * rx, y: h / 2 + Math.sin(ang) * ry, a: (rel / n) * 360 };
}

export const relSeat = (seat: number, viewer: number, n: number) => (((seat - viewer) % n) + n) % n;

/** lay a hand out as an overlapping row centred at cx, top at y */
export function rowX(count: number, cx: number, maxW: number, cardW = CW, gapMax = 0.62) {
  if (count <= 0) return [];
  const step = Math.min(cardW * gapMax + 8, count > 1 ? (maxW - cardW) / (count - 1) : 0);
  const total = cardW + step * (count - 1);
  const x0 = cx - total / 2;
  return Array.from({ length: count }, (_, i) => x0 + i * step);
}

export const t = (x: number, y: number, s: string, o: Partial<TextItem> = {}): TextItem => ({ k: 'text', x, y, t: s, size: 22, fill: C.fg, anchor: 'middle', ...o });
export const r = (x: number, y: number, w: number, h: number, o: Partial<RectItem> = {}): RectItem => ({ k: 'rect', x, y, w, h, ...o });
export const ci = (x: number, y: number, rad: number, o: Partial<CircleItem> = {}): CircleItem => ({ k: 'circle', x, y, r: rad, ...o });
export const ln = (x: number, y: number, x2: number, y2: number, o: Partial<LineItem> = {}): LineItem => ({ k: 'line', x, y, x2, y2, stroke: C.line, sw: 2, ...o });
export const card = (id: string, v: number | null, x: number, y: number, o: Partial<CardItem> = {}): CardItem => ({ k: 'card', id, v, x, y, ...o });

/** name badge for a seat (highlighted when acting) */
export function badge(x: number, y: number, name: string, active: boolean, extra = '', col = C.accent): Item[] {
  const label = extra ? `${name} · ${extra}` : name;
  const w = Math.max(90, label.length * 11 + 26);
  return [
    { k: 'rect', x: x - w / 2, y: y - 17, w, h: 34, r: 17, fill: active ? col : 'rgba(13,17,23,0.72)', stroke: active ? '#fff' : C.line, sw: active ? 2 : 1, z: 50 },
    { k: 'text', x, y: y + 6, t: label, size: 17, fill: active ? '#0d1117' : C.fg, anchor: 'middle', weight: 700, z: 51 },
  ];
}
