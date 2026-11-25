/** helpers shared by the card solitaires */
import { CH, CW, C, TABLE, type Item } from '../core/scene';
import type { Settings } from '../core/store';

export const GAP = 18;
export const MARGIN = 22;
export const colX = (i: number) => MARGIN + i * (CW + GAP);
export const widthFor = (cols: number) => MARGIN * 2 + cols * CW + (cols - 1) * GAP;

export function slot(id: string, x: number, y: number, label = '', o: Partial<Item> = {}): Item[] {
  const out: Item[] = [{ k: 'rect', id, x, y, w: CW, h: CH, r: 8, fill: 'rgba(0,0,0,.18)', stroke: 'rgba(255,255,255,.28)', sw: 2, dash: '6 5', ...(o as any) }];
  if (label) out.push({ k: 'text', x: x + CW / 2, y: y + CH / 2 + 14, t: label, size: 40, fill: 'rgba(255,255,255,.35)', font: 'sans' });
  return out;
}

/** vertical column of cards: face-down first, then face-up. Returns items and the y below the column */
export function column(opts: {
  key: string; x: number; y: number; down: number[]; up: number[]; downStep: number; upStep: number;
  movableFrom?: number; // index in `up` from which cards can be dragged (default 0)
  from?: { x: number; y: number }; // deal animation origin
}): Item[] {
  const { key, x, y, down, up, downStep, upStep, from } = opts;
  const out: Item[] = [];
  let yy = y;
  down.forEach((c) => { out.push({ k: 'card', id: 'c' + c, v: null, x, y: yy, tgt: key, from }); yy += downStep; });
  up.forEach((c, i) => {
    const above = up.slice(i + 1).map((d) => 'c' + d);
    out.push({ k: 'card', id: 'c' + c, v: c, x, y: yy, tgt: key, top: i === up.length - 1, drag: above, from });
    yy += upStep;
  });
  return out;
}

export function fitStep(maxCards: number, avail: number, base: number, min = 14) {
  if (maxCards <= 1) return base;
  return Math.max(min, Math.min(base, (avail - CH) / (maxCards - 1)));
}

export const felt = (st: Settings) => TABLE[st.table] || TABLE.green;

export function infoText(x: number, y: number, s: string, anchor: 'start' | 'end' | 'middle' = 'start'): Item {
  return { k: 'text', x, y, t: s, size: 18, fill: C.fg, anchor, font: 'mono', weight: 600, op: 0.85 };
}
