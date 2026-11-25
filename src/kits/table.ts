/** Card-table layout shared by trick-taking, shedding and rummy games. */
import { badge, C, CH, CW, relSeat, rowX, TABLE, type Item } from '../core/scene';
import type { SceneCtx } from '../core/types';

export interface TableOpts {
  n: number;
  viewer: number;
  /** per seat: card ids if visible to the viewer, otherwise the number of cards */
  hands: (number[] | number)[];
  trick?: { p: number; c: number }[];
  /** extra text after each name on the badge */
  tags?: string[];
  info?: string[];
  extra?: Item[];
  dim?: (card: number) => boolean;
  winner?: number;
  dealer?: number;
  /** face-up hands of other players are laid out in a row (dummy in bridge, open hands) */
  centerY?: number;
}

export interface Geo { W: number; H: number; spot: (rel: number) => { x: number; y: number; vertical: boolean }; handY: number; cx: number; cy: number }

export function geo(ctx: SceneCtx, n: number): Geo {
  const W = ctx.portrait ? 820 : 1240;
  const H = ctx.portrait ? 1240 : 820;
  const handY = H - CH - 40;
  const cx = W / 2, cy = ctx.portrait ? H * 0.44 : H * 0.42;
  const spot = (rel: number) => {
    if (rel === 0) return { x: cx, y: handY, vertical: false };
    const others = n - 1;
    if (ctx.portrait) {
      // opponents along the top half
      if (others === 1) return { x: cx, y: 120, vertical: false };
      const t = (rel - 1) / (others - 1);
      const ang = Math.PI * (1 - t);
      return { x: cx + Math.cos(ang) * (W / 2 - 110), y: 330 - Math.sin(ang) * 210, vertical: false };
    }
    if (others === 1) return { x: cx, y: 110, vertical: false };
    if (others === 2) return rel === 1 ? { x: 150, y: 260, vertical: true } : { x: W - 150, y: 260, vertical: true };
    if (others === 3) return rel === 1 ? { x: 120, y: cy, vertical: true } : rel === 2 ? { x: cx, y: 110, vertical: false } : { x: W - 120, y: cy, vertical: true };
    const t = (rel - 1) / (others - 1);
    const ang = Math.PI * (1 - t);
    return { x: cx + Math.cos(ang) * (W / 2 - 140), y: cy - Math.sin(ang) * (cy - 100) + 60, vertical: false };
  };
  return { W, H, spot, handY, cx, cy };
}

export function table(ctx: SceneCtx, o: TableOpts) {
  const g = geo(ctx, o.n);
  const items: Item[] = [];
  const big = ctx.settings.bigCards ? 1.12 : 1;
  for (let p = 0; p < o.n; p++) {
    const rel = relSeat(p, o.viewer, o.n);
    const sp = g.spot(rel);
    const h = o.hands[p];
    const acting = ctx.acting.includes(p);
    if (rel === 0) {
      const cards = Array.isArray(h) ? h : [];
      const xs = rowX(cards.length, g.cx, g.W - 60, CW * big);
      cards.forEach((c, i) => items.push({ k: 'card', id: 'c' + c, v: c, x: xs[i], y: g.handY - (big - 1) * CH, s: big, z: 10 + i, dim: o.dim ? o.dim(c) : false, hl: 'soft' }));
      items.push(...badge(g.cx, g.handY - 26 - (big - 1) * CH, ctx.names[p] + (o.dealer === p ? ' (D)' : ''), acting, o.tags?.[p]));
      continue;
    }
    if (Array.isArray(h)) {
      // open hand: small face-up row
      const sc = 0.62;
      const xs = rowX(h.length, sp.x, Math.min(560, g.W * 0.46), CW * sc, 0.4);
      h.forEach((c, i) => items.push({ k: 'card', id: c < 0 ? `h${p}_${i}` : 'c' + c, v: c < 0 ? null : c, x: xs[i], y: sp.y - CH * sc / 2, s: sc, z: 5 + i }));
    } else {
      const cnt = h;
      const sc = 0.5;
      const show = Math.min(cnt, 13);
      for (let i = 0; i < show; i++) {
        const off = (i - (show - 1) / 2) * 13;
        items.push(sp.vertical
          ? { k: 'card', id: `h${p}_${i}`, v: null, x: sp.x - CW * sc / 2, y: sp.y - CH * sc / 2 + off * 0.5, s: sc, z: 5 + i, still: true }
          : { k: 'card', id: `h${p}_${i}`, v: null, x: sp.x - CW * sc / 2 + off, y: sp.y - CH * sc / 2, s: sc, z: 5 + i, still: true });
      }
      const span = sp.vertical ? (Math.min(cnt, 13) - 1) * 6.5 + CH * sc / 2 : CH * sc / 2;
      if (cnt > 0) items.push({ k: 'text', x: sp.x, y: sp.y + span + 22, t: `${cnt} card${cnt === 1 ? '' : 's'}`, size: 15, fill: C.fg, op: 0.75, z: 30 });
      items.push(...badge(sp.x, sp.y - span - 24, ctx.names[p] + (o.dealer === p ? ' (D)' : ''), acting, o.tags?.[p]));
      continue;
    }
    items.push(...badge(sp.x, sp.y - 58, ctx.names[p] + (o.dealer === p ? ' (D)' : ''), acting, o.tags?.[p]));
  }
  if (o.trick) {
    for (const t of o.trick) {
      const rel = relSeat(t.p, o.viewer, o.n);
      const sp = g.spot(rel);
      const dx = sp.x - g.cx, dy = sp.y - g.cy;
      const len = Math.hypot(dx, dy) || 1;
      const x = g.cx - CW / 2 + (dx / len) * 78, y = g.cy - CH / 2 + (dy / len) * 70;
      items.push({ k: 'card', id: 'c' + t.c, v: t.c, x, y, z: 40 + o.trick.indexOf(t), glow: o.winner === t.p ? C.gold : undefined, from: rel === 0 ? undefined : { x: sp.x - CW / 2, y: sp.y - CH / 2 } });
    }
  }
  (o.info || []).forEach((line, i) => items.push({ k: 'text', x: 20, y: 34 + i * 26, t: line, size: 18, anchor: 'start', fill: i === 0 ? C.fg : C.muted, z: 60 }));
  if (o.extra) items.push(...o.extra);
  return { w: g.W, h: g.H, bg: TABLE[ctx.settings.table] || TABLE.green, items, g };
}
