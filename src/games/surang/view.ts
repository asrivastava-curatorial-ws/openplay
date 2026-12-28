/** Surang's two faces: "1983" with chunky pixels on black, in colour or on a green, amber or white
 *  screen, and "Modern" with painted caves. Same rules, same twelve-pixel puppets underneath. */
import { flip, pic, pixText, smooth, stamp, type Pic } from '../../kits/pixels';
import { BIRTH, CLOAK, DIG, FILL, FUSE, GLUED, H, OPEN, STUCK, T, W, holeAt, left, type Actor, type Game, type Hero, type Item } from './engine';

type C = CanvasRenderingContext2D;
export type Screen = 'colour' | 'green' | 'amber' | 'white';
export interface Look { modern: boolean; screen: Screen; lines: boolean }

// ------------------------------------------------------------------ the puppets: o turban, s skin, w shirt, b trousers, y bag, k shoes, e spade
const RAW = {
  stand: '....ooo.....\n...ooooo....\n..o.sks.....\n....sss.....\n...wwww.....\n..wwwyww....\n..s.wyws....\n....yww.....\n....bbb.....\n....b.b.....\n....b.b.....\n....kk.kk...',
  run1: '.....ooo....\n....ooooo...\n..oo.sks....\n.....sss....\n...wwwww....\n..swwyww.s..\n.s..wywwsw..\n....yww.....\n...bbbbb....\n..bb...bb...\n.kb.....b...\n.k......kk..',
  run2: '.....ooo....\n....ooooo...\n...o.sks....\n.....sss....\n....wwww....\n....wwyww...\n....wyws....\n....yww.....\n....bbb.....\n...bbbb.....\n...k..bk....\n......kk....',
  run3: '.....ooo....\n....ooooo...\n..oo.sks....\n.....sss....\n....wwwww...\n..swwwyw.s..\n...s.wyww...\n....yww.....\n....bbbb....\n...bb..bb...\n..kb....kk..\n..k.........',
  climb: '....ooo..s..\n...ooooo.w..\n...ooooo.w..\n....sss.ww..\n..wwwwwww...\n.ww.wwy.....\n.s..wyw.....\n....yww.....\n....bbbb....\n...bb..b....\n...b...kk...\n...kk.......',
  rope1: '.s.......s..\n.w..ooo..w..\n.ww.oooo.w..\n..w.osks.w..\n..wwwssww...\n....wwwy....\n....wwyw....\n....wyw.....\n...bbb......\n..bbbb......\n.kb..b......\n.k..kk......',
  rope2: '...s...s....\n...wooow....\n...wooooo...\n...wosks....\n....wwsw....\n....wwwy....\n....wwyw....\n....wyw.....\n....bbb.....\n....bbbb....\n....b..bk...\n...kk...k...',
  fall: '.s..ooo..s..\n.w.ooooo.w..\n.ww.sks.ww..\n..w.sss.w...\n...wwwww....\n....wwy.....\n....wyw.....\n....yww.....\n...bbbbb....\n..bb...bb...\n..k.....k...\n..k.....k...',
  dig: '............\n............\n....ooo.....\n...ooooo....\n..o.sks.....\n....sss.....\n...wwwwss...\n..wwwyw.kk..\n..wwyw...kk.\n..bbbbb...ee\n..bb.bb...ee\n..kk.kk....e',
};
/** the watchmen: carved wooden soldiers with a plumed cap (r), a big moustache (m) and a long coat (u) */
const GRD = {
  stand: '......r.....\n....rrrr....\n...rrrrr....\n...yyyyy....\n....sks.....\n...mmsmm....\n...uuuuu....\n..usuyusu...\n...uuyuu....\n...uuyuu....\n....t.t.....\n...kk.kk....',
  run1: '.......r....\n.....rrrr...\n....rrrrr...\n....yyyyy...\n.....sks....\n....mmsmm...\n...uuuuu....\n.susuyuus...\n...uuyuuu...\n..tt..uutt..\n.kt.....tk..\n.k..........',
  run2: '.......r....\n.....rrrr...\n....rrrrr...\n....yyyyy...\n.....sks....\n....mmsmm...\n....uuuu....\n....usuyu...\n....uuyu....\n....uuyu....\n....tttk....\n....kk......',
  run3: '.......r....\n.....rrrr...\n....rrrrr...\n....yyyyy...\n.....sks....\n....mmsmm...\n....uuuuu...\n...suuyus...\n....uuyuu...\n...tuu.tt...\n..tk....kk..\n..k.........',
  climb: '......r..s..\n...rrrr..u..\n...rrrrr.u..\n...yyyyyuu..\n....sss.u...\n..uuuuuu....\n.uu.uuu.....\n.s..uuu.....\n....uuuu....\n...tt..t....\n...t...kk...\n...kk.......',
  rope1: '.s.......s..\n.u..rrrr.u..\n.u.rrrrr.u..\n.uuyyyyyuu..\n..u.sks.u...\n...mmsmm....\n....uuuu....\n....uuyu....\n...uuyu.....\n..tuuut.....\n.kt...t.....\n.k...kk.....',
  rope2: '...s...s....\n...urrru....\n...rrrrr....\n...yyyyy....\n....sks.....\n...mmsmm....\n....uuuu....\n....uuyu....\n....uuyu....\n....uuut....\n....t..tk...\n...kk...k...',
  fall: '.s....r..s..\n.u..rrrr.u..\n.u.rrrrr.u..\n.uuyyyyyuu..\n..u.sks.u...\n...mmsmm....\n...uuuuu....\n...uuyuu....\n...uuyuu....\n..tt...tt...\n..t.....t...\n..k.....k...',
  dig: '......r.....\n....rrrr....\n...rrrrr....\n...yyyyy....\n....sks.....\n...mmsmm....\n...uuuuu....\n..usuyusu...\n...uuyuu....\n...uuyuu....\n....t.t.....\n...kk.kk....',
};
const POT = '............\n...yy.yy....\n..yYyyYyy...\n.yyYyyyyYy..\n..cccccccc..\n...cCCCCc...\n..cCCCCCCc..\n.cCcCcCcCCc.\n.cCCCCCCCCc.\n.cCCCCCCCCc.\n..cCCCCCCc..\n...cccccc...';
const THINGS: Record<Exclude<Item, 'gold'>, string> = {
  bomb: '.......yy...\n......y..r..\n......y.....\n....kkkk....\n...kkkkkk...\n..kkwwkkkk..\n..kwkkkkkk..\n..kkkkkkkk..\n..kkkkkkkk..\n...kkkkkk...\n....kkkk....\n............',
  glue: '............\n....yyyy....\n....yyyy....\n...bbbbbb...\n..bbbbbbbb..\n..bwwwwwwb..\n..bwggggwb..\n..bwwwwwwb..\n..bbbbbbbb..\n..bbbbbbbb..\n...bbbbbb...\n............',
  cloak: '............\n....vvvv....\n...vvyyvv...\n...vvvvvv...\n..vvvvvvvv..\n..vVvvvvVv..\n..vVvvvvVv..\n.vvVvvvvVvv.\n.vVvvVvvvVv.\n.vVvvVvvvVv.\n.vvvvvvvvvv.\n............',
  key: '............\n...yyyy.....\n..yy..yy....\n..y....y....\n..yy..yy....\n...yyyy.....\n....yy......\n....yy......\n....yyyy....\n....yy......\n....yyyy....\n............',
};
const HERO1 = { o: '#ff8c1a', s: '#e8a06a', w: '#f4f1e6', y: '#c9871f', b: '#3f7ee0', k: '#3a2a22', e: '#cfd8e3' }, HERO2 = { ...HERO1, o: '#e23d8a', w: '#ffe08a', b: '#2f9e63' };
const GUARD = { r: '#e0332c', y: '#ffd23f', s: '#d89a62', m: '#2a1a14', k: '#2a1a14', u: '#1f9c8b', t: '#f1ead8' };
const GOLD = { y: '#ffd23f', Y: '#fff3a8', c: '#8f3d1f', C: '#c8602e' }, ITEM = { y: '#ffd23f', r: '#ff4b2e', k: '#5a6272', w: '#e8eef7', b: '#3f9e5a', g: '#2c6e3e', v: '#7a4fd0', V: '#4b2c94' };
interface Theme { name: string; back: [string, string, string]; brick: [string, string, string]; stone: [string, string, string]; top: string; wood: [string, string]; glow: string }
export const THEMES: Theme[] = [
  { name: 'Mine', back: ['#1a1220', '#2a1c2c', '#38263a'], brick: ['#b4552d', '#de7f45', '#7c3419'], stone: ['#5d6476', '#838ca2', '#3b4152'], top: '', wood: ['#c98f4e', '#7d4f25'], glow: '#ffb347' },
  { name: 'Gorge', back: ['#101b2a', '#182a3e', '#223a53'], brick: ['#4d7a96', '#79abc6', '#2f5068'], stone: ['#46495a', '#6d7288', '#2a2c3a'], top: '#dff3ff', wood: ['#d0a56a', '#7d5a30'], glow: '#8fe3ff' },
  { name: 'Jungle', back: ['#0e1c17', '#152b21', '#1e3b2c'], brick: ['#a3794a', '#c99c64', '#6d4d2a'], stone: ['#5b6a58', '#829480', '#38443a'], top: '#5cb646', wood: ['#b98a4a', '#6b4a22'], glow: '#c8ff7a' },
  { name: 'Furnace', back: ['#1c0f12', '#33171a', '#4a2020'], brick: ['#8a3f4a', '#b9606a', '#5a2530'], stone: ['#4a4450', '#716a7a', '#2c2832'], top: '#ff8a3c', wood: ['#a89a94', '#5c524e'], glow: '#ff7a2e' },
  { name: 'Palace', back: ['#151230', '#1f1a45', '#2c255c'], brick: ['#c79a3e', '#eec768', '#8a6520'], stone: ['#6a5a92', '#9382be', '#42365f'], top: '#f6e3a0', wood: ['#e0b56e', '#8a6230'], glow: '#d7a6ff' },
];
const PH: Record<Exclude<Screen, 'colour'>, [number, number, number]> = { green: [80, 255, 120], amber: [255, 178, 40], white: [235, 240, 255] };
const lum = (h: string) => { const n = parseInt(h.slice(1, 7), 16); return ((n >> 16) * 0.35 + ((n >> 8) & 255) * 0.5 + (n & 255) * 0.15) / 255; };
/** a colour as this kind of screen shows it */
export const tint = (h: string, s: Screen) => { if (s === 'colour') return h; const q = [0, 0.32, 0.62, 1][Math.min(3, Math.round(lum(h) * 3.4 + 0.25))], [r, g, b] = PH[s]; return `rgb(${(r * q) | 0},${(g * q) | 0},${(b * q) | 0})`; };

type Frame = keyof typeof RAW;
interface Set2 { r: Record<Frame, HTMLCanvasElement | null>; l: Record<Frame, HTMLCanvasElement | null> }
const mk = (raw: Record<Frame, string>, pal: Record<string, string>, modern: boolean): Set2 => {
  const o = { r: {}, l: {} } as Set2;
  for (const k of Object.keys(raw) as Frame[]) { const p: Pic = pic(raw[k]), one = (q: Pic) => (modern ? stamp(smooth(smooth(q)), pal, 1, '#120a14') : stamp(q, pal)); o.r[k] = one(p); o.l[k] = one(flip(p)); }
  return o;
};
const frameOf = (a: Actor): [Frame, boolean] => {
  const n = Math.floor(a.go / 7), back = a.face < 0;
  switch (a.st) {
    case 'run': return [(['run1', 'run2', 'run3', 'run2'] as Frame[])[n % 4], back];
    case 'climb': return ['climb', Math.floor(a.go / 9) % 2 === 1];
    case 'rope': return [n % 2 ? 'rope1' : 'rope2', back];
    case 'fall': return ['fall', back];
    case 'dig': return ['dig', back];
    default: return ['stand', back];
  }
};

export class View {
  private key = ''; private hero: Set2[] = []; private guard: Set2 | null = null; private things: Partial<Record<Item, HTMLCanvasElement | null>> = {}; private low: HTMLCanvasElement | null = null; private wall: HTMLCanvasElement | null = null; private wallKey = '';
  private still: HTMLCanvasElement | null = null; private stillKey = '';
  private dust: { x: number; y: number; vx: number; vy: number; t: number; c: string; s: number }[] = []; private t = 0; private shake = 0;
  private art(look: Look, theme: number) {
    const key = `${look.modern}${look.modern ? theme : look.screen}`; if (key === this.key) return; this.key = key; this.wallKey = '';
    const p = <X extends Record<string, string>>(q: X) => (look.modern ? q : (Object.fromEntries(Object.entries(q).map(([a, b]) => [a, tint(b, look.screen)])) as X));
    this.hero = [mk(RAW, p(HERO1), look.modern), mk(RAW, p(HERO2), look.modern)]; this.guard = mk(GRD, p(GUARD), look.modern);
    const one = (s: string, q: Record<string, string>) => (look.modern ? stamp(smooth(smooth(pic(s))), q, 1, '#120a14') : stamp(pic(s), p(q)));
    this.things = { gold: one(POT, GOLD), bomb: one(THINGS.bomb, ITEM), glue: one(THINGS.glue, ITEM), cloak: one(THINGS.cloak, ITEM), key: one(THINGS.key, ITEM) };
  }
  /** size of the picture for a width: the old look in whole pixels, the modern one freely */
  event(e: { k: string; x: number; y: number }) {
    const X = e.x / T + 0.5, Y = e.y / T + 0.5, puff = (n: number, c: string[], v: number, s = 1) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, q = Math.random() * v; this.dust.push({ x: X, y: Y, vx: Math.cos(a) * q, vy: Math.sin(a) * q - v * 0.5, t: 0.4 + Math.random() * 0.5, c: c[i % c.length], s: s * (0.6 + Math.random()) }); } };
    if (e.k === 'dig') puff(14, ['#de7f45', '#b4552d', '#7c3419'], 4); else if (e.k === 'gold') puff(14, ['#ffd23f', '#fff3a8'], 5); else if (e.k === 'item') puff(10, ['#8fe3ff', '#ffffff'], 4); else if (e.k === 'crush') puff(18, ['#1f9c8b', '#e0332c', '#d89a62'], 6);
    else if (e.k === 'boom') { puff(44, ['#ffd23f', '#ff7a2e', '#e0332c', '#8a8a8a'], 13, 1.6); this.shake = 0.5; } else if (e.k === 'die') { puff(24, ['#ff8c1a', '#f4f1e6', '#3f7ee0'], 7); this.shake = 0.3; } else if (e.k === 'land') puff(4, ['#b8a48c'], 2); else if (e.k === 'gate') puff(18, ['#c792ff', '#8fe3ff'], 5);
  }
  draw(c: C, cw: number, ch: number, g: Game, dt: number, look: Look, o: { iris?: number; name: string; lives: number; no: number; wait?: boolean; edit?: boolean }) {
    this.t += dt; this.shake = Math.max(0, this.shake - dt); this.art(look, g.lv.theme ?? 0);
    for (const d of this.dust) { d.t -= dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 14 * dt; } this.dust = this.dust.filter((d) => d.t > 0);
    if (look.modern) this.rich(c, cw, ch, g, o); else this.old(c, cw, ch, g, look, o);
  }

  // ---------------------------------------------------------------- 1983
  private old(c: C, cw: number, ch: number, g: Game, look: Look, o: { iris?: number; name: string; lives: number; no: number; wait?: boolean; edit?: boolean }) {
    const VW = W * 12, VH = H * 12 + 18, S = look.screen, t = (h: string) => tint(h, S);
    if (!this.low) { this.low = document.createElement('canvas'); this.low.width = VW; this.low.height = VH; }
    const q = this.low.getContext('2d'); if (!q) return;
    q.fillStyle = '#000'; q.fillRect(0, 0, VW, VH);
    let pen: C = q; const brick = (x: number, y: number, cut = 0, col = '#c9532b') => { const q = pen; q.fillStyle = t(col); for (let r = 0; r < 3; r++) { const y0 = y + r * 4; if (y0 + 3 <= y + cut) continue; const s = r % 2 ? 0 : 6; q.fillRect(x, Math.max(y0, y + cut), 11 - (r % 2 ? 0 : 0), Math.min(3, y0 + 3 - y - cut)); q.fillStyle = '#000'; q.fillRect(x + (s || 11) - (s ? 1 : 0), y0, 1, 3); q.fillStyle = t(col); } };
    // everything that stays as it is is painted once; holes and gateways are painted each time
    const key = S + g.open + o.edit + g.tiles.join('') + g.holes.map((h) => h.x + ',' + h.y).join(';'), low = q;
    const tiles = (still: boolean, q: C) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = g.tiles[y * W + x], X = x * 12, Y = y * 12; if ((k === 'O' || (k === '#' && !!g.holes.length && !!holeAt(g, x, y))) === still) continue;
      if (k === '#' || k === '?') { const h = k === '#' && holeAt(g, x, y); if (!h) { brick(X, Y); if (k === '?' && o.edit) { q.fillStyle = '#000'; q.fillRect(X + 4, Y + 4, 4, 4); } } else if (h.t < DIG) brick(X, Y, Math.round((h.t / DIG) * 12)); else if (h.t > OPEN) brick(X, Y, Math.round((1 - (h.t - OPEN) / FILL) * 12)); }
      else if (k === '@' || k === '%') { q.fillStyle = t('#8b93a8'); q.fillRect(X, Y, 12, 11); q.fillStyle = t('#4a5064'); q.fillRect(X, Y + 5, 12, 1); q.fillRect(X + 5, Y, 1, 5); q.fillRect(X + 10, Y + 6, 1, 5); q.fillRect(X + 1, Y + 6, 1, 5); if (k === '%') { q.fillStyle = '#000'; for (const [a, b] of [[2, 1], [3, 2], [4, 3], [4, 4], [5, 5], [6, 6], [6, 7], [7, 8], [8, 9], [8, 3], [7, 4]]) q.fillRect(X + a, Y + b, 1, 1); } }
      else if (k === 'H' || (k === '^' && (g.open || o.edit))) { if (k === '^' && o.edit && x % 1 === 0) q.globalAlpha = 0.5; q.fillStyle = t('#ece4d0'); q.fillRect(X + 2, Y, 2, 12); q.fillRect(X + 8, Y, 2, 12); q.fillRect(X + 2, Y + 3, 8, 1); q.fillRect(X + 2, Y + 9, 8, 1); q.globalAlpha = 1; }
      else if (k === '-') { q.fillStyle = t('#ece4d0'); q.fillRect(X, Y + 1, 12, 1); q.fillStyle = t('#a08a5a'); for (let i = 1; i < 12; i += 4) q.fillRect(X + i, Y + 2, 2, 1); }
      else if (k === 'D') { q.fillStyle = t('#b07a34'); q.fillRect(X + 2, Y, 8, 12); q.fillStyle = '#000'; q.fillRect(X + 5, Y, 1, 12); q.fillStyle = t('#ffd23f'); q.fillRect(X + 7, Y + 5, 2, 2); }
      else if (k === 'O') { const n = Math.floor(this.t * 8); q.fillStyle = t(['#8fe3ff', '#c792ff'][n % 2]); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + this.t * 3; q.fillRect(Math.round(X + 5.5 + Math.cos(a) * 4.5), Math.round(Y + 5.5 + Math.sin(a) * 5.5), 2, 2); } }
    } };
    if (this.stillKey !== key) { this.stillKey = key; if (!this.still) { this.still = document.createElement('canvas'); this.still.width = VW; this.still.height = VH; } const b = this.still.getContext('2d'); if (b) { b.fillStyle = '#000'; b.fillRect(0, 0, VW, VH); pen = b; tiles(true, b); pen = low; } }
    if (this.still) q.drawImage(this.still, 0, 0); if (g.holes.length || g.lv.gates.length) tiles(false, q);
    for (const p of g.puddles) { q.fillStyle = t('#9be35a'); q.fillRect(p.x * 12 + 1, p.y * 12 + 10, 10, 2); q.fillRect(p.x * 12 + 3, p.y * 12 + 9, 5, 1); }
    for (const i of g.items) { const e = this.things[i.k]; if (e) q.drawImage(e, i.x * 12, i.y * 12); }
    for (const b of g.bombs) { const e = this.things.bomb; if (e && (b.t > 30 || b.t % 6 < 3)) q.drawImage(e, b.x * 12, b.y * 12); }
    // people are drawn on the finished picture: there they can move by less than one of its big dots
    const people: { e: HTMLCanvasElement | null; x: number; y: number }[] = [], dot = t('#ffd23f'), live = o.iris === undefined || o.iris >= 1;
    const put = (a: Actor, s: Set2, shift = 0) => { const [f, back] = frameOf(a), e = (back ? s.l : s.r)[f], x = (a.x / T) * 12 + shift, y = (a.y / T) * 12; if (!e) return; if (live) people.push({ e, x, y }); else q.drawImage(e, Math.round(x), Math.round(y)); };
    for (const e of g.guards) { if (e.st === 'birth' && e.t % 8 < 4) continue; if (e.st === 'stuck' && e.t > STUCK - 30) { const s = e.t % 6 < 3 ? 1 : -1; put(e, this.guard!, s); } else put(e, this.guard!); if (e.gold) { const x = (e.x / T) * 12 + 9, y = (e.y / T) * 12 + 8; if (live) people.push({ e: null, x, y }); else { q.fillStyle = dot; q.fillRect(Math.round(x), Math.round(y), 2, 2); } } }
    g.heroes.forEach((h, n) => { if (h.st === 'dead' ? h.t % 6 < 3 && h.t < 60 : h.cloak <= 0 || h.cloak > 90 ? h.cloak <= 0 || h.t % 4 < 2 : h.t % 8 < 4) put(h, this.hero[n]); });
    for (const b of g.blasts) { const r = (1 - b.t / 24) * 28; q.strokeStyle = t(b.t % 4 < 2 ? '#ffffff' : '#ff7a2e'); q.lineWidth = 2; q.strokeRect(Math.round(b.x * 12 + 6 - r) + 0.5, Math.round(b.y * 12 + 6 - r * 0.6) + 0.5, Math.round(r * 2), Math.round(r * 1.2)); }
    for (const d of this.dust) { q.fillStyle = t(d.c); q.fillRect(Math.round(d.x * 12), Math.round(d.y * 12), d.s > 1.3 ? 2 : 1, d.s > 1.3 ? 2 : 1); }
    q.fillStyle = t('#c9532b'); q.fillRect(0, H * 12 + 1, VW, 2);
    const y = H * 12 + 7, ink = t('#f4f1e6');
    pixText(q, 'SCORE ' + String(g.score).padStart(7, '0'), 4, y, ink); pixText(q, 'MEN ' + String(Math.max(0, o.lives)).padStart(2, '0'), 156, y, ink, 1, 'center'); pixText(q, 'GOLD ' + String(left(g)).padStart(2, '0'), 226, y, left(g) ? ink : t('#ffd23f'), 1, 'center'); pixText(q, 'LEVEL ' + String(o.no).padStart(2, '0'), VW - 4, y, ink, 1, 'right');
    if (o.iris !== undefined && o.iris < 1) { q.fillStyle = '#000'; const R = o.iris * 200; for (let b = 0; b < VH; b += 2) { const dy = b - VH / 2, w = R * R > dy * dy ? Math.sqrt(R * R - dy * dy) : 0; q.fillRect(0, b, Math.max(0, VW / 2 - w), 2); q.fillRect(VW / 2 + w, b, VW, 2); } }
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, cw, ch); c.imageSmoothingEnabled = false;
    const k = Math.min(cw / VW, ch / VH), kk = k >= 2 ? Math.floor(k * 2) / 2 : k, X = Math.round((cw - VW * kk) / 2), Y = Math.round((ch - VH * kk) / 2); c.drawImage(this.low, X, Y, VW * kk, VH * kk); this.box = [X, Y, kk * 12];
    for (const p of people) { const x = Math.round(X + p.x * kk), y = Math.round(Y + p.y * kk); if (p.e) c.drawImage(p.e, x, y, p.e.width * kk, p.e.height * kk); else { c.fillStyle = dot; c.fillRect(x, y, 2 * kk, 2 * kk); } }
    if (look.lines && kk >= 2) { c.fillStyle = 'rgba(0,0,0,.24)'; const st = kk; for (let b = 0; b < VH; b++) c.fillRect(X, Y + (b + 1) * st - Math.max(1, st * 0.34), VW * kk, Math.max(1, st * 0.34)); }
  }
  /** where the grid is on the canvas: x, y and the size of a tile */
  box: [number, number, number] = [0, 0, 12];

  // ---------------------------------------------------------------- modern
  private paintWall(g: Game, o: { edit?: boolean }) {
    const Q = 48, th = THEMES[(g.lv.theme ?? 0) % THEMES.length], key = this.key + g.tiles.join('') + g.open + o.edit; if (key === this.wallKey) return; this.wallKey = key;
    if (!this.wall) { this.wall = document.createElement('canvas'); this.wall.width = W * Q; this.wall.height = H * Q + 14; }
    const c = this.wall.getContext('2d'); if (!c) return; const at = (x: number, y: number) => (x < 0 || x >= W || y >= H ? '@' : y < 0 ? ' ' : g.tiles[y * W + x]), rnd = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5; return v - Math.floor(v); };
    const bg = c.createLinearGradient(0, 0, 0, H * Q); bg.addColorStop(0, th.back[2]); bg.addColorStop(0.5, th.back[1]); bg.addColorStop(1, th.back[0]); c.fillStyle = bg; c.fillRect(0, 0, W * Q, H * Q + 14);
    for (let y = 0; y < H; y++) for (let x = 0; x < W + 1; x++) { const n = x * 31 + y * 77; c.globalAlpha = 0.1 + rnd(n) * 0.14; c.fillStyle = rnd(n + 3) < 0.5 ? '#000' : th.back[2]; const X = x * Q - (y % 2) * 24; c.beginPath(); c.roundRect?.(X + 2, y * Q + 2, Q - 4, Q - 4, 7); c.fill(); } c.globalAlpha = 1;
    for (const [lx, ly] of [[5, 3], [22, 5], [13, 10], [3, 12], [25, 13]]) { const l = c.createRadialGradient(lx * Q, ly * Q, 8, lx * Q, ly * Q, 260); l.addColorStop(0, th.glow + '33'); l.addColorStop(1, th.glow + '00'); c.fillStyle = l; c.fillRect(lx * Q - 260, ly * Q - 260, 520, 520); }
    // shadows of everything solid on the wall behind
    c.fillStyle = 'rgba(0,0,0,.34)'; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ('#@?%D'.includes(at(x, y))) c.fillRect(x * Q + 7, y * Q + 9, Q, Q);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = at(x, y), X = x * Q, Y = y * Q;
      if (k === '#' || k === '?') this.brick(c, X, Y, th, at(x, y - 1), rnd(x * 7 + y * 13)); if (k === '?' && o.edit) { c.fillStyle = '#000a'; c.fillRect(X + 14, Y + 14, 20, 20); }
      if (k === '@' || k === '%') {
        const [m, h, d] = th.stone; c.fillStyle = m; c.fillRect(X, Y, Q, Q); c.fillStyle = h; c.fillRect(X, Y, Q, 4); c.fillRect(X, Y, 3, Q); c.fillStyle = d; c.fillRect(X, Y + Q - 4, Q, 4); c.fillRect(X + Q - 3, Y, 3, Q); c.globalAlpha = 0.5; for (let i = 0; i < 6; i++) c.fillRect(X + 6 + rnd(x + y * 9 + i) * 34, Y + 7 + rnd(x * 5 + y + i * 3) * 32, 3, 3); c.globalAlpha = 1;
        if (k === '%') { c.strokeStyle = '#0d0a12'; c.lineWidth = 3; c.lineJoin = 'round'; c.beginPath(); c.moveTo(X + 8, Y + 2); c.lineTo(X + 20, Y + 16); c.lineTo(X + 16, Y + 27); c.lineTo(X + 30, Y + 46); c.moveTo(X + 20, Y + 16); c.lineTo(X + 40, Y + 10); c.moveTo(X + 16, Y + 27); c.lineTo(X + 3, Y + 34); c.stroke(); }
      }
      if (k === 'H' || (k === '^' && (g.open || o.edit))) { if (k === '^') { c.globalAlpha = g.open ? 1 : 0.45; if (g.open) { c.fillStyle = th.glow + '30'; c.fillRect(X, Y, Q, Q); } } const [w, d] = k === '^' ? ['#ffe08a', '#a8741c'] : th.wood; c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(X + 13, Y + 3, 6, Q); c.fillRect(X + 37, Y + 3, 6, Q); for (const r of [8, 24, 40]) { c.fillStyle = d; c.fillRect(X + 9, Y + r, 30, 6); c.fillStyle = w; c.fillRect(X + 9, Y + r, 30, 3.5); } for (const r of [8, 33]) { c.fillStyle = d; c.fillRect(X + r, Y, 7, Q); c.fillStyle = w; c.fillRect(X + r, Y, 4, Q); } c.globalAlpha = 1; }
      if (k === '-') { c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(X, Y + 11, Q, 4); c.fillStyle = '#7a5a30'; c.fillRect(X, Y + 3, Q, 6); c.fillStyle = '#d9b678'; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(X + i * 8, Y + 9); c.lineTo(X + i * 8 + 4, Y + 3); c.lineTo(X + i * 8 + 8, Y + 3); c.lineTo(X + i * 8 + 4, Y + 9); c.fill(); } if (at(x - 1, y) !== '-') { c.fillStyle = '#3a2a1a'; c.fillRect(X, Y, 5, 12); } if (at(x + 1, y) !== '-') { c.fillStyle = '#3a2a1a'; c.fillRect(X + Q - 5, Y, 5, 12); } }
      if (k === 'D') { c.fillStyle = '#4d2f14'; c.fillRect(X + 6, Y, 36, Q); c.fillStyle = '#9a622b'; for (const r of [9, 20, 31]) c.fillRect(X + r, Y, 9, Q); c.fillStyle = '#c9ced8'; c.fillRect(X + 6, Y + 8, 36, 5); c.fillRect(X + 6, Y + 36, 36, 5); if (at(x, y - 1) !== 'D' || at(x, y + 1) === '#') { c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(X + 34, Y + 25, 6, 0, 7); c.fill(); c.fillStyle = '#222'; c.fillRect(X + 33, Y + 23, 2, 6); } }
    }
    c.fillStyle = th.stone[2]; c.fillRect(0, H * Q, W * Q, 14); c.fillStyle = th.stone[1]; c.fillRect(0, H * Q, W * Q, 3);
  }
  private brick(c: C, X: number, Y: number, th: Theme, above: string, r: number, cut = 0) {
    const Q = 48, [m, h, d] = th.brick; c.save(); if (cut) { c.beginPath(); c.rect(X, Y + cut, Q, Q - cut); c.clip(); } c.fillStyle = d; c.fillRect(X, Y, Q, Q);
    const b = (x: number, y: number, w: number) => { c.fillStyle = m; c.fillRect(x + 1.5, y + 1.5, w - 3, 13); c.fillStyle = h; c.fillRect(x + 1.5, y + 1.5, w - 3, 3.2); c.fillRect(x + 1.5, y + 1.5, 2.4, 13); };
    b(X, Y, 28); b(X + 28, Y, 20); b(X, Y + 16, 14); b(X + 14, Y + 16, 34); b(X, Y + 32, 24); b(X + 24, Y + 32, 24); c.globalAlpha = 0.12 + r * 0.14; c.fillStyle = r > 0.5 ? '#000' : '#fff'; c.fillRect(X, Y, Q, Q); c.globalAlpha = 1;
    if (th.top && !'#@?%'.includes(above) && !cut) { c.fillStyle = th.top; c.fillRect(X, Y, Q, 5); for (let i = 0; i < 6; i++) c.fillRect(X + i * 8 + 1, Y + 5, 5, 2 + ((i * 7 + X) % 5)); }
    c.restore();
  }
  private rich(c: C, cw: number, ch: number, g: Game, o: { iris?: number; name: string; lives: number; no: number; wait?: boolean; edit?: boolean }) {
    const Q = 48, VW = W * Q, HUD = 58, VH = H * Q + 14 + HUD, th = THEMES[(g.lv.theme ?? 0) % THEMES.length]; this.paintWall(g, o);
    const k = Math.min(cw / VW, ch / VH), X = (cw - VW * k) / 2, Y = (ch - VH * k) / 2; this.box = [X, Y + HUD * k, Q * k];
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#0b0710'; c.fillRect(0, 0, cw, ch); c.imageSmoothingEnabled = true; const sx = this.shake * 14 * Math.sin(this.t * 90), sy = this.shake * 10 * Math.cos(this.t * 77);
    c.setTransform(k, 0, 0, k, X + sx * k, Y + (HUD + sy) * k); if (this.wall) c.drawImage(this.wall, 0, 0);
    // open and closing holes
    for (const h of g.holes) { const hx = h.x * Q, hy = h.y * Q; c.fillStyle = th.back[0]; c.fillRect(hx, hy, Q, Q); c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(hx, hy, 6, Q); const cut = h.t < DIG ? (h.t / DIG) * Q : h.t > OPEN ? (1 - (h.t - OPEN) / FILL) * Q : Q; if (cut < Q) this.brick(c, hx, hy, th, '#', 0.4, cut || 0.01); else if (h.t > OPEN - 90) { c.fillStyle = th.brick[1]; for (let i = 0; i < 4; i++) c.fillRect(hx + 6 + i * 11, hy + Q - 5 - ((this.t * 40 + i * 9) % 14), 4, 4); } }
    for (const [gx, gy] of g.lv.gates) { const cx = gx * Q + 24, cy = gy * Q + 24; const rg = c.createRadialGradient(cx, cy, 2, cx, cy, 30); rg.addColorStop(0, '#f2e6ff'); rg.addColorStop(0.35, '#a86bffcc'); rg.addColorStop(1, '#5a2cff00'); c.fillStyle = rg; c.fillRect(cx - 30, cy - 30, 60, 60); c.strokeStyle = '#d9c2ff'; c.lineWidth = 3; for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(cx, cy, 15 + i * 3, 21 - i, 0, this.t * (3 + i) + i * 2, this.t * (3 + i) + i * 2 + 1.7); c.stroke(); } }
    for (const p of g.puddles) { c.fillStyle = '#6fbf3a'; c.beginPath(); c.ellipse(p.x * Q + 24, p.y * Q + 45, 22, 6, 0, 0, 7); c.fill(); c.fillStyle = '#c8ff7a'; c.beginPath(); c.ellipse(p.x * Q + 18, p.y * Q + 43, 7, 2, 0, 0, 7); c.fill(); }
    for (const i of g.items) { const e = this.things[i.k]; if (!e) continue; const X0 = i.x * Q, Y0 = i.y * Q; if (i.k === 'gold') { const l = c.createRadialGradient(X0 + 24, Y0 + 20, 3, X0 + 24, Y0 + 20, 40); l.addColorStop(0, '#ffd23f55'); l.addColorStop(1, '#ffd23f00'); c.fillStyle = l; c.fillRect(X0 - 16, Y0 - 20, 80, 80); } c.drawImage(e, X0 - 1, Y0 - 2 + (i.k === 'gold' ? 0 : Math.sin(this.t * 4 + i.x) * 3)); if (i.k === 'gold') { const s = (this.t * 0.7 + i.x * 0.37 + i.y * 0.21) % 1; if (s < 0.16) { const a = Math.sin((s / 0.16) * 3.14) * 9; c.fillStyle = '#fff'; c.beginPath(); c.moveTo(X0 + 32, Y0 + 10 - a); c.lineTo(X0 + 34, Y0 + 10); c.lineTo(X0 + 32, Y0 + 10 + a); c.lineTo(X0 + 30, Y0 + 10); c.fill(); c.beginPath(); c.moveTo(X0 + 32 - a, Y0 + 10); c.lineTo(X0 + 32, Y0 + 8); c.lineTo(X0 + 32 + a, Y0 + 10); c.lineTo(X0 + 32, Y0 + 12); c.fill(); } } }
    for (const b of g.bombs) { const e = this.things.bomb; if (e) { const s = 1 + Math.max(0, 1 - b.t / FUSE) * 0.2 * (b.t % 10 < 5 ? 1 : 0); c.save(); c.translate(b.x * Q + 24, b.y * Q + 44); c.scale(s, s); c.drawImage(e, -25, -46); c.restore(); } }
    const put = (a: Actor, s: Set2, alpha = 1) => { const [f, back] = frameOf(a), e = (back ? s.l : s.r)[f]; if (!e) return; const X0 = (a.x / T) * Q, Y0 = (a.y / T) * Q; if (a.st === 'run' || a.st === 'stand') { c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(X0 + 24, Y0 + 47, 16, 3.5, 0, 0, 7); c.fill(); } c.globalAlpha = alpha; c.drawImage(e, X0 - 1, Y0 - 1); c.globalAlpha = 1; };
    for (const e of g.guards) { const j = e.st === 'stuck' && e.t > STUCK - 36 ? Math.sin(this.t * 60) * 2.5 : 0; c.save(); c.translate(j, 0); put(e, this.guard!, e.st === 'birth' ? 0.3 + 0.7 * (e.t / BIRTH) : 1); c.restore(); if (e.gold) { c.fillStyle = '#ffd23f'; c.strokeStyle = '#120a14'; c.lineWidth = 2; c.beginPath(); c.arc((e.x / T) * Q + 38, (e.y / T) * Q + 32, 6, 0, 7); c.fill(); c.stroke(); } if (e.glued > 0) { c.fillStyle = '#6fbf3acc'; c.beginPath(); c.ellipse((e.x / T) * Q + 24, (e.y / T) * Q + 42, 18, 8 * Math.min(1, e.glued / GLUED + 0.4), 0, 0, 7); c.fill(); } }
    g.heroes.forEach((h, n) => { if (h.st === 'dead') return; const near = h.cloak > 0 && h.cloak < 90 && h.t % 12 < 6; put(h, this.hero[n], h.cloak > 0 && !near ? 0.38 : 1); if (h.cloak > 0) { c.strokeStyle = '#c792ff'; c.lineWidth = 3; c.beginPath(); c.arc((h.x / T) * Q + 24, (h.y / T) * Q + 24, 31, -1.57, -1.57 + 6.283 * (h.cloak / CLOAK)); c.stroke(); } });
    for (const b of g.blasts) { const a = b.t / 24, r = (1 - a) * 120 + 20, l = c.createRadialGradient(b.x * Q + 24, b.y * Q + 24, 2, b.x * Q + 24, b.y * Q + 24, r); l.addColorStop(0, `rgba(255,255,230,${a})`); l.addColorStop(0.5, `rgba(255,150,40,${a * 0.8})`); l.addColorStop(1, 'rgba(255,60,0,0)'); c.fillStyle = l; c.fillRect(b.x * Q + 24 - r, b.y * Q + 24 - r, r * 2, r * 2); }
    for (const d of this.dust) { c.globalAlpha = Math.min(1, d.t * 3); c.fillStyle = d.c; const s = 6 * d.s; c.fillRect(d.x * Q - s / 2, d.y * Q - s / 2, s, s); } c.globalAlpha = 1;
    // the board above
    c.setTransform(k, 0, 0, k, X, Y); c.fillStyle = '#1a1220'; c.fillRect(0, 0, VW, HUD - 4); c.fillStyle = th.brick[0]; c.fillRect(0, HUD - 6, VW, 4);
    const ink = '#f4ead6'; pixText(c, String(g.score).padStart(7, '0'), 20, 16, ink, 3.4); for (let i = 0; i < Math.min(6, o.lives); i++) { const e = this.hero[0].r.stand; if (e) c.drawImage(e, 200 + i * 34, 6, 42, 42); }
    pixText(c, `${o.no}. ${o.name}`, VW / 2 + 40, 18, th.glow, 3, 'center'); const gold = this.things.gold; if (gold) c.drawImage(gold, VW - 92, 3, 48, 48); pixText(c, String(left(g)), VW - 98, 16, left(g) ? ink : '#ffd23f', 3.4, 'right');
    const h: Hero = g.heroes[0]; let bx = VW - 190; for (const [n, i] of [[h.keys, 'key'], [h.glue, 'glue'], [h.bombs, 'bomb']] as [number, Item][]) if (n > 0) { const e = this.things[i]; pixText(c, String(n), bx, 18, ink, 2.6, 'right'); if (e) c.drawImage(e, bx - 62, 5, 42, 42); bx -= 74; }
    if (o.iris !== undefined && o.iris < 1) { c.save(); c.beginPath(); c.rect(0, 0, VW, VH); c.arc(VW / 2, VH / 2, o.iris * 860, 0, 6.2832, true); c.fillStyle = '#0b0710'; c.fill('evenodd'); c.restore(); }
  }
}
