/** Jugaad Jets — the parts of an arena that move: the express, trolleys, the crane's magnet, the gong,
 *  water, flames and weather. */
import { moverAt, trainAt, trainDue, type Game } from './engine';
import { lights, themeOf } from './scenery';
import { BRASS, CREAM, FONT, IRON, RUBBER, STEEL, WOOD, disc, line, part, parts, put, type C, type Sheet } from './art';

const seg = (c: C, n: number[], w: number, col: string) => { c.beginPath(); c.moveTo(n[0], n[1]); for (let i = 2; i < n.length; i += 2) c.lineTo(n[i], n[i + 1]); c.lineWidth = w; c.strokeStyle = col; c.lineCap = c.lineJoin = 'round'; c.stroke(); };
const box = (c: C, x: number, y: number, w: number, h: number, col: string, lw = 0, ink = '#17172b') => { c.fillStyle = col; c.fillRect(x, y, w, h); if (lw) { c.lineWidth = lw; c.strokeStyle = ink; c.strokeRect(x, y, w, h); } };

/** an engine or a coach, 300 long, 158 high, running to the right */
function car(c: C, loco: boolean, h: number) {
  const ink = '#17172b';
  if (loco) {
    part(c, `M4 20h214q52 6 72 74l4 34h-290z`, '#c23b3b', { w: 4, ink, s: [4, -6] }); box(c, 6, 76, 280, 14, '#ffd23f'); part(c, 'M222 34q26 6 40 42h-40z', '#bfe6e2', { w: 3, ink }); box(c, 184, 34, 28, 42, '#bfe6e2', 3, ink);
    for (let i = 0; i < 6; i++) box(c, 24 + i * 24, 32, 13, 34, '#8d2626', 2.4, ink); c.font = `800 22px ${FONT}`; c.fillStyle = CREAM; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('झुमरी एक्सप्रेस', 112, 108); disc(c, 284, 104, 9, '#fff6cf', 3, ink); part(c, `M262 128h34l8 20h-34z`, '#ffd23f', { w: 3, ink });
  } else {
    part(c, `M2 14q0 -6 8 -6h280q8 0 8 6v114h-296z`, '#2f5fa8', { w: 4, ink, s: [4, -6] }); box(c, 4, 78, 292, 12, CREAM); for (let i = 0; i < 7; i++) { box(c, 46 + i * 31, 32, 22, 32, i % 3 === 1 ? '#ffe08a' : '#bfe6e2', 2.8, ink); seg(c, [46 + i * 31, 48, 68 + i * 31, 48], 2, ink); } for (const x of [10, 262]) { box(c, x, 26, 28, 98, '#264d8a', 3, ink); box(c, x + 6, 34, 16, 24, '#bfe6e2', 2, ink); }
  }
  box(c, 4, 126, 292, 9, '#3a3f58', 3, ink); for (const x of [44, 84, 216, 256]) { disc(c, x, h - 14, 14, '#4b5170', 3, ink); disc(c, x, h - 14, 5, STEEL, 2, ink); }
}

export function stageBack(c: C, sh: Sheet, g: Game, t: number, x0: number, x1: number) {
  const { def } = g.w, T = themeOf(def.id);
  for (const [x, y] of lights(g.w)) {
    if (x < x0 - 60 || x > x1 + 60) continue;
    const s = Math.sin(t * 9 + x) * 2, h = 27 + Math.sin(t * 15 + x) * 4;
    for (const [k, col] of [[1, '#d62828'], [0.74, '#ff8c1a'], [0.42, '#ffe45e']] as [number, string][]) { c.fillStyle = col; c.beginPath(); c.moveTo(x - 10 * k, y + 4); c.quadraticCurveTo(x - 13 * k + s, y - h * 0.4 * k, x + s, y - h * k); c.quadraticCurveTo(x + 13 * k + s, y - h * 0.4 * k, x + 10 * k, y + 4); c.fill(); }
  }
  for (const m of def.movers || []) {
    const q = moverAt(m, g.t), w = q.w, x = q.x - w / 2;
    if (m.kind === 'magnet') { seg(c, [q.x, 506, q.x, q.y - 4], 7, T.ink); seg(c, [q.x, 506, q.x, q.y - 4], 2.6, '#aab5c2'); box(c, q.x - 26, 498, 52, 14, '#d98a2b', 3, T.ink); parts(c, [[`M${x} ${q.y}h${w}v14q0 16 -24 18h${48 - w}q-24 -2 -24 -18z`, '#c0392b', { w: 3.4, ink: T.ink }], [`M${x + 12} ${q.y + 25}h26v14h-26zM${x + w - 38} ${q.y + 25}h26v14h-26z`, '#e9edf2', { w: 2.8, ink: T.ink }], [`M${q.x - 22} ${q.y - 14}h44l8 14h-60z`, IRON, { w: 3, ink: T.ink }]]); if (Math.sin(t * 5) > 0.2) line(c, `M${q.x - 34} ${q.y + 40}q${8 + Math.sin(t * 30) * 5} 10 18 2q10 -8 18 2q8 10 24 -2`, 2, '#9fe8ff'); }
    else { const top = 380; seg(c, [q.x, top, x + 10, q.y], 2.8, T.ink); seg(c, [q.x, top, x + w - 10, q.y], 2.8, T.ink); disc(c, q.x, top - 4, 11, STEEL, 3, T.ink); disc(c, q.x, top - 4, 3.6, T.ink); parts(c, [[`M${x} ${q.y}h${w}l-9 30h${18 - w}z`, m.dx > 0 ? '#d7263d' : '#2f7ab8', { w: 3.4, ink: T.ink }], [`M${x - 3} ${q.y - 1}h${w + 6}v8h${-w - 6}z`, WOOD, { w: 2.8, ink: T.ink }]]); for (let i = 1; i < 5; i++) seg(c, [x + (i * w) / 5, q.y + 10, x + (i * w) / 5 + (2.5 - i) * 2, q.y + 27], 2, 'rgba(20,10,30,.4)'); }
  }
  if (def.gong) {
    const q = def.gong, k = g.gongT > 0 ? (g.gongT / 7) ** 2 : 0, a = Math.sin(t * 11) * 0.24 * k, r = q.r;
    c.save(); c.translate(q.x, q.y - 80); c.rotate(a); c.translate(0, 80); if (g.gongT <= 0) { c.globalAlpha = 0.24 + Math.sin(t * 3) * 0.1; disc(c, 0, 0, r + 13, '#ffd166'); c.globalAlpha = 1; }
    disc(c, 0, 0, r, BRASS, 4, T.ink); disc(c, -2, -3, r * 0.84, '#f3c452'); disc(c, 0, 0, r * 0.4, BRASS, 2.6, T.ink); for (let i = 0; i < 12; i++) { const b = (i / 12) * 6.283; disc(c, Math.cos(b) * r * 0.68, Math.sin(b) * r * 0.68, 3, '#9a6a14'); } c.restore();
  }
  // the express
  const tr = def.train, q = tr ? trainAt(tr, def.w, g.t) : null;
  if (tr) { const due = trainDue(tr, g.t), on = (due < 3.6 || q) && Math.sin(t * 13) > 0; for (const x of [150, def.w - 150]) { seg(c, [x, tr.y + tr.h, x, tr.y + 44], 6, T.ink); disc(c, x, tr.y + 40, 12, on ? '#ff3b3b' : '#5a2530', 3, T.ink); if (on) { c.globalAlpha = 0.4; disc(c, x, tr.y + 40, 24, '#ff3b3b'); c.globalAlpha = 1; } } }
  if (tr && q) for (let i = 0, n = Math.round(tr.len / 300); i < n; i++) { const a = q.dir > 0 ? q.x1 - (i + 1) * 300 : q.x0 + i * 300; if (a > x1 || a + 300 < x0) continue; const s = sh.get(i ? 'coach' : 'loco', [-6, -6, 310, tr.h + 6], (d) => car(d, !i, tr.h)); c.save(); c.translate(q.dir > 0 ? a : a + 300, tr.y); c.scale(q.dir, 1); put(c, s); c.restore(); }
}

export function stageFront(c: C, g: Game, t: number, x0: number, y0: number, x1: number, y1: number) {
  const { def } = g.w;
  if (def.water !== undefined && y1 > def.water - 8) {
    const y = def.water, wave = (x: number, k: number) => Math.sin(x * 0.021 + t * 1.7 + k) * 2.6 + Math.sin(x * 0.053 - t * 2.3 + k) * 1.5, a = Math.floor(x0 / 16) * 16;
    const G = c.createLinearGradient(0, y, 0, def.h); G.addColorStop(0, 'rgba(38,150,160,.5)'); G.addColorStop(1, 'rgba(14,58,86,.78)'); c.fillStyle = G; c.beginPath(); c.moveTo(a, y1 + 10); for (let x = a; x <= x1 + 16; x += 16) c.lineTo(x, y + wave(x, 0)); c.lineTo(x1 + 16, y1 + 10); c.fill();
    c.lineWidth = 4; c.strokeStyle = '#d6fbf4'; c.beginPath(); for (let x = a; x <= x1 + 16; x += 16) c.lineTo(x, y + wave(x, 0)); c.stroke(); c.lineWidth = 2; c.strokeStyle = 'rgba(214,251,244,.35)'; for (const d of [26, 62, 108]) { c.setLineDash([46, 60]); c.lineDashOffset = t * 18 * (d === 62 ? -1 : 1); c.beginPath(); for (let x = a; x <= x1 + 16; x += 16) c.lineTo(x, y + d + wave(x, d)); c.stroke(); } c.setLineDash([]);
  }
  for (const w of g.waves) { const k = 1 - w.r / w.max; for (const [d, col, lw] of [[0, '#ffd166', 9], [-22, '#fff3d6', 5]] as [number, string, number][]) { if (w.r + d < 4) continue; c.globalAlpha = k; c.lineWidth = lw * k + 1; c.strokeStyle = col; c.beginPath(); c.arc(w.x, w.y, w.r + d, 0, 6.283); c.stroke(); } c.globalAlpha = 1; }
  void y0;
}

/** rain, mist, leaves, fireflies: drawn over the picture in screen pixels, moving with the camera */
export function weather(c: C, id: string, t: number, w: number, h: number, cx: number, cy: number, rich: number) {
  const n = Math.round((id === 'junction' ? 70 : 26) * rich * Math.min(1.3, (w * h) / 700000 + 0.4)), fr = (v: number, m: number) => ((v % m) + m) % m, rnd = (i: number, k: number) => { const s = Math.sin(i * 91.7 + k * 47.3) * 43758.5; return s - Math.floor(s); };
  if (id === 'junction') { c.strokeStyle = 'rgba(214,232,246,.42)'; c.lineCap = 'round'; for (const L of [0, 1]) { c.lineWidth = L ? 1.8 : 1.1; c.beginPath(); for (let i = L; i < n; i += 2) { const s = L ? 980 : 700, x = fr(rnd(i, 1) * w - cx * (L ? 1 : 0.6) - t * 190, w + 60) - 30, y = fr(rnd(i, 2) * h - cy * (L ? 1 : 0.6) + t * s, h + 60) - 30; c.moveTo(x, y); c.lineTo(x - 5, y + (L ? 26 : 17)); } c.stroke(); } return; }
  for (let i = 0; i < n; i++) {
    const p = 0.6 + rnd(i, 3) * 0.7, x = fr(rnd(i, 1) * w - cx * p + Math.sin(t * (0.4 + rnd(i, 4)) + i) * 34 + t * (id === 'chai' || id === 'chhat' ? 14 : 3), w + 40) - 20, y = fr(rnd(i, 2) * h - cy * p + Math.cos(t * 0.5 + i) * 20 + t * (id === 'chai' ? 22 : id === 'kabaad' ? -20 : 4), h + 40) - 20, tw = 0.5 + 0.5 * Math.sin(t * (1.5 + rnd(i, 5) * 2.5) + i * 2);
    if (id === 'chai') { c.save(); c.translate(x, y); c.rotate(t * (0.6 + rnd(i, 6)) + i); c.fillStyle = i % 3 ? '#7cc36a' : '#d8e27a'; c.beginPath(); c.ellipse(0, 0, 4.6 * p, 2 * p, 0, 0, 6.283); c.fill(); c.restore(); }
    else if (id === 'kabaad' || id === 'jantar') { const col = id === 'kabaad' ? '#ffb347' : '#ffe9a8'; c.globalAlpha = tw * 0.22; disc(c, x, y, 7 * p, col); c.globalAlpha = 0.3 + tw * 0.7; disc(c, x, y, 1.8 * p, col); }
    else { c.globalAlpha = 0.2 + tw * 0.35; disc(c, x, y, 1.6 * p, id === 'chhat' ? '#ffe6b0' : '#fff6d8'); }
  }
  c.globalAlpha = 1;
}
export { RUBBER };
