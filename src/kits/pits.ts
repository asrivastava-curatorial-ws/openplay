/** Drawing for mancala-family boards (Kalah, Oware, Pallanguzhi): two rows of pits, optional stores. */
import type { SceneCtx } from '../core/types';
import { C, PCOL, type Item, type Scene } from '../core/scene';
import { layout, players, note } from './board';

export interface PitView {
  /** pits in board order: seat 0's row left→right (bottom), then seat 1's row right→left (top) */
  pits: number[];
  per: number;
  stores?: number[];
  /** seeds each player has captured (shown in the panel / stores) */
  caught: number[];
  turn: number;
  over: boolean;
  last?: number[];
  blocked?: boolean[];
  info?: string[];
}

const SEED = ['#e8c07a', '#d98e4c', '#b0563a', '#efe3c2', '#8d6e63'];

export function pitScene(v: PitView, ctx: SceneCtx): Scene {
  const per = v.per, pitR = per >= 7 ? 46 : 54, gap = pitR * 2 + 18, storeW = v.stores ? 110 : 0;
  const bw = per * gap + storeW * 2 + 60, bh = 2 * gap + 80;
  const flip = ctx.seat === 1 && ctx.local[1] && !ctx.local[0];
  const L = layout(ctx, bw, bh + 60, 280, 200);
  const ox = L.bx + 30 + storeW, oy = L.by + 60;
  const items: Item[] = [{ k: 'rect', x: L.bx, y: oy - 20, w: bw, h: bh, r: 60, fill: '#7a4a24', stroke: '#4d2c12', sw: 4 }];
  const pos = (i: number) => {
    let row = i < per ? 1 : 0, col = i < per ? i : 2 * per - 1 - i;
    if (flip) { row = 1 - row; col = per - 1 - col; }
    return { x: ox + col * gap + gap / 2, y: oy + 20 + row * gap + gap / 2 };
  };
  v.pits.forEach((n, i) => {
    const p = pos(i);
    const blocked = v.blocked?.[i];
    items.push({ k: 'circle', id: 'pit' + i, x: p.x, y: p.y, r: pitR, fill: blocked ? '#3b2210' : '#5c3518', stroke: v.last?.includes(i) ? C.gold : '#3b2210', sw: v.last?.includes(i) ? 4 : 2, hl: 'soft' });
    if (blocked) { items.push({ k: 'text', x: p.x, y: p.y + 10, t: '✕', size: 30, fill: '#8a5a33' }); return; }
    // seeds: a few dots, then the count
    const show = Math.min(n, 14);
    for (let k = 0; k < show; k++) {
      const a = k * 2.4, rr = 6 + 4.2 * Math.sqrt(k);
      items.push({ k: 'circle', x: p.x + Math.cos(a) * Math.min(rr, pitR - 14), y: p.y + Math.sin(a) * Math.min(rr, pitR - 14), r: 7, fill: SEED[(i + k) % SEED.length], stroke: 'rgba(0,0,0,.35)', sw: 1 });
    }
    const top = (i < per) === !flip;
    items.push({ k: 'text', x: p.x, y: top ? p.y + pitR + 26 : p.y - pitR - 12, t: String(n), size: 20, fill: '#f3e2c4', weight: 800 });
  });
  if (v.stores) {
    for (const p of [0, 1]) {
      const right = (p === 0) !== flip;
      const x = right ? ox + per * gap + 10 : L.bx + 30, y = oy;
      items.push({ k: 'rect', x, y, w: storeW - 20, h: 2 * gap + 40, r: 50, fill: '#5c3518', stroke: '#3b2210', sw: 2 });
      items.push({ k: 'text', x: x + (storeW - 20) / 2, y: y + gap + 28, t: String(v.stores[p]), size: 34, fill: PCOL[p ? 3 : 0], weight: 800 });
    }
  }
  items.push(...players(L, [0, 1].map((p) => ({ name: ctx.names[p], active: !v.over && v.turn === p, extra: `${v.caught[p]} seeds`, col: PCOL[p ? 3 : 0] }))));
  (v.info || []).forEach((t, k) => { if (!L.portrait) items.push(note(L, k, t)); });
  return { w: L.W, h: L.H, items };
}
