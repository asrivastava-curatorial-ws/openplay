/** Mutant City — the pixel-art view. Everything is drawn into a low-resolution frame (the 16-colour
 *  EGA palette plus two skin tones) that the game then scales up with crisp pixels. Tiles, sprites and
 *  the parallax backgrounds are all drawn in code — there are no image files. */
import { HERO_W, POINTS, T, type EK, type Ent, type Game, type Theme } from './engine';

export const VH = 240;
export const P: Record<string, string> = {
  k: '#000000', b: '#0000aa', g: '#00aa00', c: '#00aaaa', r: '#aa0000', m: '#aa00aa', n: '#aa5500', l: '#aaaaaa',
  d: '#555555', B: '#5555ff', G: '#55ff55', C: '#55ffff', R: '#ff5555', M: '#ff55ff', Y: '#ffff55', w: '#ffffff',
  s: '#ffbb88', S: '#c87848',
};
const RGB: Record<string, number[]> = Object.fromEntries(Object.entries(P).map(([k, v]) => [k, [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16))]));
type Ctx = CanvasRenderingContext2D;
type Cv = HTMLCanvasElement;
const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; g.imageSmoothingEnabled = false; return { c, g }; };
const hash = (x: number, y: number) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dith = (x: number, y: number, v: number) => BAYER[(y & 3) * 4 + (x & 3)] / 16 < v;

/** paint a canvas pixel by pixel from palette letters (null = transparent) */
function paint(w: number, h: number, f: (x: number, y: number) => string | null | undefined | false): Cv {
  const o = mk(w, h), im = o.g.createImageData(w, h), d = im.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = f(x, y);
    if (!ch) continue;
    const c = RGB[ch], i = (y * w + x) * 4;
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
  }
  o.g.putImageData(im, 0, 0);
  return o.c;
}
const fromRows = (rows: string[]) => paint(Math.max(...rows.map((r) => r.length)), rows.length, (x, y) => { const ch = rows[y][x]; return ch && ch !== '.' ? ch : null; });
const swap = (rows: string[], map: Record<string, string>) => rows.map((r) => r.replace(/./g, (ch) => map[ch] ?? ch));

// ------------------------------------------------------------------ item sprites (12 wide)
const GEM = ['...CCCCCC...', '..CwwCCCCc..', '.CwCCCCCCcc.', 'cccccccccccc', '.cCCCCCCCcc.', '..cCCCCCcc..', '...cCCCcc...', '....cCcc....', '.....cc.....'];
const SHARD = ['.....w......', '....wR......', '....RRr.....', '...RRRRr....', '...RwRRr....', '..RRRRRrr...', '..RwRRRrr...', '..RRRRRrr...', '...RRRRr....', '....RRr.....', '.....r......'];
const ITEMS: Record<string, string[]> = {
  $: GEM,
  '*': swap(GEM, { C: 'M', c: 'm' }),
  '+': ['....dddd....', '...d....d...', '.wwwwwwwwwl.', '.wwwwRRwwwl.', '.wwwwRRwwwl.', '.wwRRRRRRwl.', '.wwRRRRRRwl.', '.wwwwRRwwwl.', '.wwwwRRwwwl.', '.llllllllll.'],
  A: ['..Y.Y.Y.Y...', '..Y.Y.Y.Y...', '..n.n.n.n...', '.gggggggggg.', '.gGGGGGGGGg.', '.gYYYYYYYYg.', '.gGGGGGGGGg.', '.gGGGGGGGGg.', '.gggggggggg.'],
  Z: ['....llll....', '...bBBBBb...', '...bCwCCb...', '...bCCwCb...', '...bCCCCb...', '...bCwCCb...', '...bCCwCb...', '...bCCCCb...', '...bBBBBb...', '....llll....'],
  N: ['.....ddl....', '....dd.l....', '....gGg.....', '...gGGGgg...', '..gGgGgGgg..', '..gGGGGGgg..', '..gGgGgGgg..', '...gGGGgg...', '....ggg.....'],
  M: ['............', '.....RR.....', '....dRRd....', '...dddddd...', '..dllllllld.', '.dddddddddd.', '.kkkkkkkkkk.'],
  I: ['.....YY.....', '.....YY.....', '....YwYY....', 'YYYYYwYYYYYY', '.YYYYYYYYYY.', '..YYYYYYYY..', '...YYYYYY...', '..YYYnnYYY..', '.YYY....YYY.', '.YY......YY.'],
  '1': ['...rrrrr....', '..rRRRRRr...', '..rrrrrrrr..', '...kssss....', '...kkkkk....', '...kssss....', '....sSs.....', '..bbbbbbb...', '.bbBbbbbbb..'],
  K: ['............', '.YYYY.......', 'YnnnnY......', 'Yn..nYYYYYYY', 'Yn..nYnnnYnY', 'YnnnnY...Y.Y', '.YYYY.......'],
  r: SHARD,
  g: swap(SHARD, { R: 'G', r: 'g' }),
  u: swap(SHARD, { R: 'B', r: 'b' }),
  H: ['.s........s.', '.s..kkkk..s.', '.w.kkkkkk.w.', '.w.kssssk.w.', '.w.sllsll.w.', '.w.ssssss.w.', '.w..sRRs..w.', '.ww..ss..ww.', '..wwwwwwww..', '...wwbbww...', '...wwbbww...', '...wwBbww...', '...wwwwww...', '...wwwwww...', '...wlwwlw...', '...wwwwww...', '...dddddd...', '...dd..dd...', '...dd..dd...', '...dd..dd...', '..kkk..kkk..'],
};
// a 3x5 pixel font for signs and score pop-ups
const FONT: Record<string, string> = {
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111',
  '+': '000010111010000', '!': '010010010000010', A: '010101111101101', E: '111100110100111', H: '101101111101101', I: '111010010010111', K: '101110100110101', L: '100100100100111', P: '110101110100100', T: '111010010010010', U: '101101101101111', X: '101101010101101', Y: '101101010010010', O: '111101101101111', S: '111100111001111', C: '111100100100111', R: '110101110101101', D: '110101101101110', N: '111101101101101', G: '111100101101111', M: '101111111101101', V: '101101101101010', W: '101101111111101', B: '110101110101110', F: '111100110100100', J: '001001001101111', Q: '111101101111001', Z: '111001010100111', ' ': '000000000000000',
};
export function pixText(g: Ctx, s: string, x: number, y: number, col: string, shadow?: string) {
  const draw = (ox: number, oy: number, c: string) => {
    g.fillStyle = P[c];
    [...s.toUpperCase()].forEach((ch, i) => { const f = FONT[ch] ?? FONT[' ']; for (let j = 0; j < 15; j++) if (f[j] === '1') g.fillRect(ox + i * 4 + (j % 3), oy + Math.floor(j / 3), 1, 1); });
  };
  if (shadow) draw(x + 1, y + 1, shadow);
  draw(x, y, col);
}
const textW = (s: string) => s.length * 4 - 1;

// ------------------------------------------------------------------ tiles, per theme
interface Atlas { top: Cv[]; wall: Cv[]; plat: Cv; crate: Cv; locker: Cv; lockerOpen: Cv; spikes: Cv; slimeTop: Cv[]; slime: Cv[] }
function brick(x: number, y: number, base: string, hi: string, mortar: string) {
  const off = (y >> 2) % 2 ? 4 : 0;
  if (y % 4 === 3 || (x + off) % 8 === 7) return mortar;
  return y % 4 === 0 && (x + off) % 8 < 3 ? hi : base;
}
function stone(x: number, y: number, v: number) {
  const off = (y >> 3) % 2 ? 4 : 0, bx = (x + off) % 8, by = y % 8;
  if (by === 7 || bx === 7) return 'k';
  if (by === 0 || bx === 0) return 'l';
  return hash(x + v * 31, y) < 0.12 ? 'k' : 'd';
}
function panel(x: number, y: number) {
  if (y === 0 || x === 0) return 'l';
  if (y === 15 || x === 15) return 'k';
  if ((x === 2 || x === 13) && (y === 2 || y === 13)) return 'l';
  if (x === 8) return 'k';
  return 'd';
}
function makeAtlas(theme: Theme): Atlas {
  let top: Cv[], wall: Cv[], plat: Cv;
  if (theme === 'street') {
    wall = [0, 1].map((v) => paint(16, 16, (x, y) => (v && x === 3 && y === 9 ? 'k' : brick(x, y, 'r', 'R', 'k'))));
    top = [0, 1].map((v) => paint(16, 16, (x, y) => (y === 0 ? 'w' : y < 3 ? (x % 8 === 7 && y === 2 ? 'd' : 'l') : y === 3 ? 'd' : y === 4 ? 'k' : brick(x + v * 4, y, 'r', 'R', 'k'))));
    plat = paint(16, 16, (x, y) => (y === 0 ? 'R' : y < 5 ? (y > 1 && y < 4 && x % 4 === 1 ? 'k' : 'r') : y === 5 ? 'k' : null));
  } else if (theme === 'sewer') {
    wall = [0, 1].map((v) => paint(16, 16, (x, y) => stone(x, y, v)));
    top = [0, 1].map((v) => paint(16, 16, (x, y) => { const moss = 2 + Math.floor(hash(x, v) * 3); if (y < moss) return y === 0 ? 'G' : (x + y) % 3 ? 'g' : 'G'; if (y < moss + 3 && hash(x, 7 + v) < 0.12) return 'g'; return stone(x, y, v); }));
    plat = paint(16, 16, (x, y) => (y > 5 ? null : x < 2 ? (y === 0 || y === 5 ? 'k' : 'l') : ['k', 'C', 'c', 'c', 'b', 'k'][y]));
  } else if (theme === 'lab') {
    wall = [0, 1].map((v) => paint(16, 16, (x, y) => (v && y > 4 && y < 11 && x > 3 && x < 7 ? (y % 2 ? 'k' : 'l') : panel(x, y))));
    top = [0, 1].map(() => paint(16, 16, (x, y) => (y < 4 ? ((x + y) % 8 < 4 ? 'Y' : 'k') : y === 4 ? 'l' : panel(x, y))));
    plat = paint(16, 16, (x, y) => (y === 0 ? 'w' : y < 4 ? (x % 3 === 2 ? 'k' : 'l') : y === 4 ? 'd' : y === 5 ? 'k' : null));
  } else {
    wall = [0, 1].map((v) => paint(16, 16, (x, y) => (x === 15 || y === 15 ? 'n' : x === 0 || y === 0 ? 'w' : (x + y + v) % 6 === 0 ? 'w' : 'Y')));
    top = wall;
    plat = paint(16, 16, (x, y) => (y === 0 ? 'w' : y < 4 ? ((x + y) % 5 === 0 ? 'w' : 'M') : y === 4 ? 'm' : y === 5 ? 'k' : null));
  }
  const crate = paint(16, 16, (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return 'k';
    if (x < 3 || y < 3 || x > 12 || y > 12) return (x === 1 && y === 1) || (x === 14 && y === 14) ? 'l' : 'S';
    if (Math.abs(x - y) < 2) return 'S';
    return (x + y * 3) % 7 === 0 ? 'k' : 'n';
  });
  const locker = paint(16, 16, (x, y) => {
    if (x === 0 || x === 15 || y === 0) return 'k';
    if (y === 15) return 'd';
    if (x === 1 || y === 1) return 'w';
    if (x === 14) return 'd';
    if (y % 2 === 1 && y > 2 && y < 9 && x > 3 && x < 12) return 'k';
    if (x > 9 && x < 13 && y > 9 && y < 13) return x === 11 && y > 10 ? 'k' : 'Y';
    return 'l';
  });
  const lockerOpen = paint(16, 16, (x, y) => (x === 0 || x === 15 || y === 0 ? 'k' : x < 3 ? (x === 1 ? 'w' : 'l') : y === 15 ? 'd' : x === 3 || y === 1 ? 'd' : 'k'));
  const spikes = paint(16, 16, (x, y) => {
    if (y >= 13) return y === 15 ? 'k' : 'd';
    if (y < 5) return null;
    const i = x % 4, half = ((y - 5) / 8) * 2;
    if (Math.abs(i - 1.5) <= half) return i - 1.5 < -half + 0.9 ? 'w' : i - 1.5 > half - 0.9 ? 'd' : 'l';
    return null;
  });
  const slimeTop = [0, 1, 2, 3].map((f) => paint(16, 16, (x, y) => {
    const surf = 4 + Math.round(Math.sin(((x + f * 4) / 16) * Math.PI * 2) * 1.2);
    if (y < surf) return y === surf - 2 && hash(x + f, 3) < 0.15 ? 'G' : null;
    if (y === surf) return 'G';
    return hash(x, y + f * 16) < 0.06 ? 'G' : 'g';
  }));
  const slime = [0, 1, 2, 3].map((f) => paint(16, 16, (x, y) => (hash(x, (y + f * 4) % 16) < 0.05 ? 'G' : hash(x + 9, y) < 0.04 ? 'k' : 'g')));
  return { top, wall, plat, crate, locker, lockerOpen, spikes, slimeTop, slime };
}

// ------------------------------------------------------------------ parallax backgrounds (320 wide, repeating)
interface Bg { layers: [Cv, number][]; lights: [number, number, string, number][]; tanks: [number, number][] }
function buildings(seed: number, minH: number, maxH: number, minW: number, maxW: number) {
  const out: { x: number; w: number; top: number; i: number }[] = [];
  let x = 0, i = 0;
  while (x < 320) { const w = Math.round(minW + hash(i, seed) * (maxW - minW)), top = 208 - Math.round(minH + hash(i, seed + 1) * (maxH - minH)); out.push({ x, w: Math.min(w, 320 - x), top, i }); x += w + (hash(i, seed + 2) < 0.3 ? 4 : 0); i++; }
  return out;
}
function makeBg(theme: Theme): Bg {
  const lights: Bg['lights'] = [], tanks: Bg['tanks'] = [];
  if (theme === 'street') {
    const sky = paint(320, 240, (x, y) => {
      const mx = x - 250, my = y - 34;
      if (mx * mx + my * my < 169) return hash(x, y) < 0.08 || (mx + 3) ** 2 + (my - 2) ** 2 < 6 ? 'd' : mx + my < -7 ? 'w' : 'l';
      if (y < 150 && hash(x, y) > 0.996) return hash(y, x) > 0.5 ? 'w' : 'l';
      return dith(x, y, 1.1 - y / 120) ? 'b' : 'k';
    });
    const far = buildings(3, 60, 150, 16, 34);
    const farL = paint(320, 240, (x, y) => {
      const b = far.find((q) => x >= q.x && x < q.x + q.w);
      if (!b || y < b.top || y >= 208) return null;
      const lx = x - b.x, ly = y - b.top;
      if (lx === 0) return 'B';
      if (lx > 1 && lx < b.w - 2 && ly > 3 && lx % 4 < 2 && ly % 6 > 1 && ly % 6 < 5) return hash(Math.floor(lx / 4) + b.i * 13, Math.floor(ly / 6)) < 0.18 ? 'Y' : 'k';
      return 'b';
    });
    const near = buildings(11, 30, 110, 30, 60);
    const nearL = paint(320, 240, (x, y) => {
      const b = near.find((q) => x >= q.x && x < q.x + q.w);
      if (!b) return null;
      const lx = x - b.x, ly = y - b.top;
      // water tank and aerial on some roofs
      if (hash(b.i, 40) < 0.4 && ly < 0 && ly >= -13 && lx > 5 && lx < 17) return ly > -4 ? (lx === 7 || lx === 15 || ly === -3 ? 'd' : null) : lx === 6 || lx === 16 || ly === -13 ? 'k' : ly % 3 === 0 ? 'S' : 'n';
      if (hash(b.i, 41) > 0.6 && lx === b.w - 6 && ly < 0 && ly > -18) return 'l';
      if (y < b.top || y >= 208) return null;
      if (ly === 0) return 'l';
      if (lx === 0 || lx === b.w - 1) return 'k';
      // a fire escape down one side
      if (hash(b.i, 42) < 0.5 && lx > b.w - 10 && lx < b.w - 2 && ly % 16 === 12) return 'k';
      if (hash(b.i, 42) < 0.5 && lx === b.w - 3 && ly > 12) return 'k';
      if (lx > 2 && lx < b.w - 3 && ly > 4 && lx % 6 > 1 && lx % 6 < 5 && ly % 10 > 2 && ly % 10 < 8) return hash(Math.floor(lx / 6) + b.i * 7, Math.floor(ly / 10)) < 0.3 ? 'Y' : 'k';
      return (lx + ly) % 9 === 0 ? 'k' : 'd';
    });
    return { layers: [[sky, 0.05], [farL, 0.2], [nearL, 0.45]], lights, tanks };
  }
  if (theme === 'sewer') {
    const wall = paint(320, 240, (x, y) => {
      const ax = (x % 160) - 80, inner = Math.abs(ax) < 44 && y > 96 - Math.sqrt(Math.max(0, 44 * 44 - ax * ax)) + 44, outer = Math.abs(ax) < 52 && y > 96 - Math.sqrt(Math.max(0, 52 * 52 - ax * ax)) + 44;
      if (inner) return y > 196 ? (dith(x + Math.floor(y / 3), y, 0.35) ? 'b' : 'k') : 'k';
      if (outer) { const k = Math.floor(Math.atan2(y - 140, ax) * 9); return (k + 40) % 2 ? 'd' : hash(k, 5) < 0.5 ? 'l' : 'd'; }
      const off = (y >> 3) % 2 ? 8 : 0;
      if ((y % 8 === 0 || (x + off) % 16 === 0) && (x + y) % 2 === 0) return 'd';
      return hash(x, y) < 0.015 ? 'b' : 'k';
    });
    const pipes = paint(320, 240, (x, y) => {
      if (y >= 36 && y <= 44) { if (x % 64 < 3) return y === 36 || y === 44 ? 'k' : 'l'; return y === 36 || y === 44 ? 'k' : y === 38 ? 'C' : y === 43 ? 'b' : 'c'; }
      if (y > 44 && y < 208 && x >= 100 && x <= 107) return x === 100 || x === 107 ? 'k' : x === 102 ? 'C' : 'c';
      if (y >= 116 && y <= 124 && x >= 96 && x <= 111) { const dx = x - 103.5, dy = y - 120; const d = dx * dx + dy * dy; return d < 16 && d > 7 ? 'R' : d <= 2 ? 'r' : null; }
      if (y >= 150 && y <= 156) { if (x % 80 < 3) return y === 150 || y === 156 ? 'k' : 'd'; return y === 150 || y === 156 ? 'k' : y === 151 ? 'S' : 'n'; }
      if ((y > 44 && y < 52 && hash(x, 1) < 0.02) || (y > 156 && y < 162 && hash(x, 2) < 0.02)) return 'B';
      return null;
    });
    return { layers: [[wall, 0.2], [pipes, 0.45]], lights, tanks };
  }
  if (theme === 'lab') {
    const wall = paint(320, 240, (x, y) => (y % 32 === 0 || x % 32 === 0 ? (x % 32 === 0 && y % 32 === 0 ? 'B' : 'b') : hash(x, y) < 0.01 ? 'b' : 'k'));
    for (let i = 0; i < 3; i++) tanks.push([30 + i * 110, 120]);
    const kit = paint(320, 240, (x, y) => {
      // consoles
      for (let i = 0; i < 3; i++) {
        const cx = 80 + i * 110;
        if (x >= cx && x < cx + 44 && y >= 150 && y < 208) {
          const lx = x - cx, ly = y - 150;
          if (lx === 0 || lx === 43 || ly === 0) return 'k';
          if (ly === 1) return 'l';
          if (ly > 4 && ly < 22 && lx > 4 && lx < 30) return ly % 3 === 0 ? 'c' : 'b';
          return (lx + ly) % 11 === 0 ? 'k' : 'd';
        }
      }
      // specimen tanks
      for (const [tx, ty] of tanks) {
        if (x >= tx && x < tx + 28 && y >= ty && y < 208) {
          const lx = x - tx, ly = y - ty;
          if (ly < 6 || ly > 82) return ly % 3 === 0 ? 'k' : 'd';
          if (lx === 0 || lx === 27) return 'c';
          const body = Math.hypot(lx - 14, (ly - 34) * 0.6) < 7 || (Math.abs(lx - 14) < 4 && ly > 34 && ly < 70) || (Math.abs(lx - 14) < 9 && ly > 40 && ly < 46);
          if (body) return 'k';
          return lx < 5 && dith(lx, ly, 0.5) ? 'g' : dith(lx, ly, 0.45) ? 'g' : 'k';
        }
      }
      // cables from the ceiling
      const cab = [20, 61, 140, 210, 275];
      for (const cx of cab) if (y < 60 + (cx % 30) && Math.abs(x - cx - Math.sin(y / 12) * 2) < 1) return 'd';
      return null;
    });
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) lights.push([80 + i * 110 + 33 + (j % 2) * 5, 156 + Math.floor(j / 2) * 6, ['R', 'Y', 'G', 'C'][(i + j) % 4], i * 1.3 + j]);
    return { layers: [[wall, 0.2], [kit, 0.45]], lights, tanks };
  }
  const sparkle = paint(320, 240, (x, y) => {
    const dx = Math.abs((x % 80) - 40), dy = Math.abs((y % 80) - 40);
    if (dx + dy === 22) return 'm';
    const h = hash(x, y);
    return h > 0.996 ? 'M' : h > 0.992 ? 'C' : h > 0.99 ? 'b' : 'k';
  });
  return { layers: [[sparkle, 0.15]], lights, tanks };
}

// ------------------------------------------------------------------ the renderer
const SPRITES = new Map<string, Cv>();
type Rect = [number, number, number, number, string];
/** draw rectangles with a one-pixel black outline round the whole shape */
function outlined(lg: Ctx, cmds: Rect[]) {
  lg.fillStyle = P.k;
  for (const [x, y, w, h] of cmds) lg.fillRect(x - 1, y - 1, w + 2, h + 2);
  for (const [x, y, w, h, c] of cmds) { lg.fillStyle = P[c]; lg.fillRect(x, y, w, h); }
}
interface Part { x: number; y: number; vx: number; vy: number; t: number; c: string; grav: number; s: number }
interface Pop { x: number; y: number; t: number; text: string; c: string }
const GOO: Partial<Record<EK, string[]>> = { slug: ['m', 'M', 'G'], roach: ['n', 'S', 'k'], hopper: ['g', 'G', 'Y'], wasp: ['Y', 'k', 'C'] };

export class Renderer {
  theme: Theme;
  atlas: Atlas;
  bg: Bg;
  low = mk(320, VH);
  vw = 320;
  camX = -1;
  parts: Part[] = [];
  pops: Pop[] = [];
  flash = 0;
  shootT = 0;
  shake = 0;
  seen = new WeakSet<object>();
  constructor(theme: Theme) { this.theme = theme; this.atlas = makeAtlas(theme); this.bg = makeBg(theme); }

  resize(vw: number) { vw = Math.max(240, Math.min(480, Math.round(vw))); if (vw !== this.vw) { this.vw = vw; this.low = mk(vw, VH); } }

  burst(x: number, y: number, cols: string[], n: number, sp: number, grav = 500, life = 0.7, s = 1) {
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = sp * (0.3 + Math.random() * 0.7); this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * 0.4, t: life * (0.5 + Math.random() * 0.5), c: cols[i % cols.length], grav, s }); }
  }
  pop(x: number, y: number, text: string, c = 'Y') { this.pops.push({ x, y, t: 0.9, text, c }); }

  /** consume the engine's effect list */
  effects(g: Game) {
    for (const f of g.fx) {
      if (f.k === 'goo') { this.burst(f.x, f.y, GOO[f.c as EK] ?? ['G', 'g'], 16, 110); const pts = POINTS[f.c as EK]; if (pts) this.pop(f.x - 6, f.y - 12, String(pts)); }
      else if (f.k === 'spark') this.burst(f.x, f.y, ['Y', 'w', 'l'], 6, 140, 200, 0.25);
      else if (f.k === 'splinter') this.burst(f.x, f.y, ['n', 'S', 'k'], 12, 120, 600, 0.8, 2);
      else if (f.k === 'blood') { this.burst(f.x, f.y, ['R', 'r'], 6, 70); this.flash = 0.12; }
      else if (f.k === 'sparkle') { this.burst(f.x, f.y, f.c === '$' || f.c === '*' ? ['w', 'C', 'Y'] : ['w', 'Y'], 8, 50, -30, 0.5); if (f.c === '$') this.pop(f.x - 6, f.y - 10, '100', 'C'); if (f.c === '*') this.pop(f.x - 6, f.y - 10, '500', 'M'); if (f.c === '1') this.pop(f.x - 6, f.y - 10, '1UP', 'G'); }
    }
    g.fx.length = 0;
    for (const b of g.booms) if (!this.seen.has(b)) { this.seen.add(b); this.burst(b.x, b.y, ['Y', 'R', 'n', 'd'], b.r > 30 ? 40 : 14, b.r > 30 ? 220 : 130, 400, 0.9, 2); this.shake = Math.max(this.shake, b.r > 30 ? 0.6 : 0.2); }
  }

  /** draw a frame; dt advances the particles and the camera */
  draw(out: Ctx, cw: number, ch: number, g: Game, t: number, dt: number) {
    const { vw } = this, lg = this.low.g;
    this.effects(g);
    // camera: look ahead of the agent, never past the ends of the level
    const p = g.hero, maxX = Math.max(0, g.w * T - vw);
    const want = Math.max(0, Math.min(maxX, p.x + HERO_W / 2 - vw / 2 + p.face * 28));
    this.camX = this.camX < 0 ? want : this.camX + (want - this.camX) * Math.min(1, dt * 4);
    this.shake = Math.max(0, this.shake - dt);
    const sx = this.shake > 0 ? Math.round((Math.random() - 0.5) * 6 * this.shake) : 0, sy = this.shake > 0 ? Math.round((Math.random() - 0.5) * 6 * this.shake) : 0;
    const cx = Math.round(this.camX) + sx;
    lg.setTransform(1, 0, 0, 1, 0, 0);
    lg.fillStyle = P.k; lg.fillRect(0, 0, vw, VH);
    for (const [im, f] of this.bg.layers) { const off = -Math.floor(cx * f) % 320; for (let x = off - 320; x < vw; x += 320) lg.drawImage(im, x, sy); }
    // the lab's blinking lights and tank bubbles move with the near layer
    if (this.theme === 'lab') {
      const off = -Math.floor(cx * 0.45) % 320;
      for (let k = -1; k * 320 + off < vw; k++) {
        const ox = off + k * 320;
        for (const [x, y, c, ph] of this.bg.lights) if (Math.sin(t * 3 + ph * 2.1) > 0) { lg.fillStyle = P[c]; lg.fillRect(ox + x, y + sy, 2, 2); }
        for (const [tx, ty] of this.bg.tanks) for (let b = 0; b < 4; b++) { const by = ty + 80 - ((t * 18 + b * 19) % 74); lg.fillStyle = P.G; lg.fillRect(ox + tx + 6 + ((b * 7) % 16), Math.round(by) + sy, 1 + (b % 2), 1 + (b % 2)); }
      }
    }
    lg.setTransform(1, 0, 0, 1, -cx, sy);
    this.tiles(lg, g, cx, t);
    this.items(lg, g, cx, t);
    this.bombs(lg, g, t);
    for (const e of g.ents) if (!e.dead && e.x + e.w > cx - 40 && e.x < cx + vw + 40) this.enemy(lg, e, t, g);
    this.hero(lg, g, t, dt);
    this.shots(lg, g, t);
    for (const b of g.booms) this.boom(lg, b.x, b.y, b.r, b.t);
    // particles and pop-ups
    for (const q of this.parts) { q.t -= dt; q.vy += q.grav * dt; q.x += q.vx * dt; q.y += q.vy * dt; lg.fillStyle = P[q.c]; lg.fillRect(Math.round(q.x), Math.round(q.y), q.s, q.s); }
    this.parts = this.parts.filter((q) => q.t > 0);
    for (const q of this.pops) { q.t -= dt; q.y -= 22 * dt; pixText(lg, q.text, Math.round(q.x), Math.round(q.y), q.c, 'k'); }
    this.pops = this.pops.filter((q) => q.t > 0);
    lg.setTransform(1, 0, 0, 1, 0, 0);
    if (this.flash > 0) { this.flash -= dt; lg.globalAlpha = 0.35; lg.fillStyle = P.R; lg.fillRect(0, 0, vw, VH); lg.globalAlpha = 1; }
    if (p.power > 0 && p.power < 2 && Math.floor(t * 8) % 2) { lg.globalAlpha = 0.15; lg.fillStyle = P.Y; lg.fillRect(0, 0, vw, VH); lg.globalAlpha = 1; }
    // scale up with crisp pixels
    const s = Math.min(cw / vw, ch / VH), dw = Math.round(vw * s), dh = Math.round(VH * s);
    out.imageSmoothingEnabled = false;
    out.fillStyle = '#000'; out.fillRect(0, 0, cw, ch);
    out.drawImage(this.low.c, 0, 0, vw, VH, Math.round((cw - dw) / 2), Math.round((ch - dh) / 2), dw, dh);
  }

  tiles(lg: Ctx, g: Game, cx: number, t: number) {
    const a = this.atlas, x0 = Math.max(0, Math.floor(cx / T) - 1), x1 = Math.min(g.w - 1, Math.floor((cx + this.vw) / T) + 1), f = Math.floor(t * 6) % 4;
    const at = (x: number, y: number) => (y < 0 || y >= g.h || x < 0 || x >= g.w ? '#' : g.grid[y][x]);
    for (let y = 0; y < g.h; y++) for (let x = x0; x <= x1; x++) {
      const ch = g.grid[y][x], px = x * T, py = y * T;
      switch (ch) {
        case '#': { const v = hash(x, y) < 0.5 ? 0 : 1; lg.drawImage(at(x, y - 1) !== '#' && y > 0 ? a.top[v] : a.wall[v], px, py); break; }
        case '=': lg.drawImage(a.plat, px, py); break;
        case 'B': lg.drawImage(a.crate, px, py); break;
        case 'L': lg.drawImage(a.locker, px, py); break;
        case 'l': lg.drawImage(a.lockerOpen, px, py); break;
        case '^': lg.drawImage(a.spikes, px, py); break;
        case '~': lg.drawImage(at(x, y - 1) === '~' ? a.slime[(f + x) % 4] : a.slimeTop[(f + x) % 4], px, py); break;
        case 'R': case 'G': case 'U': this.gate(lg, px, py, ch, at(x, y - 1) !== ch, at(x, y + 1) !== ch, t); break;
        case 'X': case 'x': this.exitDoor(lg, px, py, ch === 'X' && (g.card || !!g.def.secret || !!g.def.boss), t); break;
        case 'C': this.flag(lg, px, py, Math.abs(g.check[0] - (px + 3)) < 1 && Math.abs(g.check[1] - (py - 6)) < 1, t); break;
        case 'S': this.portal(lg, px, py, t); break;
      }
    }
  }
  gate(lg: Ctx, px: number, py: number, ch: string, top: boolean, bottom: boolean, t: number) {
    const col = ch === 'R' ? 'R' : ch === 'G' ? 'G' : 'B', dim = ch === 'R' ? 'r' : ch === 'G' ? 'g' : 'b';
    for (let y = 0; y < 16; y++) {
      if (Math.random() < 0.08) continue;
      lg.fillStyle = P[(y + Math.floor(t * 30)) % 4 ? col : dim]; lg.fillRect(px + 5, py + y, 1, 1); lg.fillRect(px + 10, py + y, 1, 1);
      lg.fillStyle = P[(y + Math.floor(t * 20)) % 3 ? 'w' : col]; lg.fillRect(px + 6, py + y, 4, 1);
    }
    lg.fillStyle = P.d;
    if (top) { lg.fillRect(px + 2, py, 12, 4); lg.fillStyle = P.l; lg.fillRect(px + 2, py, 12, 1); lg.fillStyle = P[col]; lg.fillRect(px + 7, py + 2, 2, 2); }
    if (bottom) { lg.fillStyle = P.d; lg.fillRect(px + 2, py + 12, 12, 4); lg.fillStyle = P.l; lg.fillRect(px + 2, py + 12, 12, 1); }
  }
  exitDoor(lg: Ctx, px: number, py: number, open: boolean, t: number) {
    const y0 = py - 16;
    lg.fillStyle = P.d; lg.fillRect(px, y0, 16, 32);
    lg.fillStyle = P.k; lg.fillRect(px + 2, y0 + 4, 12, 28);
    lg.fillStyle = open ? P.g : P.r; lg.fillRect(px + 3, y0 + 5, 10, 27);
    lg.fillStyle = open ? P.G : P.R; lg.fillRect(px + 3, y0 + 5, 1, 27); lg.fillRect(px + 3, y0 + 5, 10, 1);
    lg.fillStyle = P.k; lg.fillRect(px + 5, y0 + 9, 6, 8); lg.fillRect(px + 5, y0 + 20, 6, 8);
    lg.fillStyle = P.Y; lg.fillRect(px + 11, y0 + 18, 1, 2);
    // the sign above
    lg.fillStyle = P.k; lg.fillRect(px - 1, y0 - 8, 18, 8);
    pixText(lg, 'EXIT', px + 1, y0 - 6, open ? (Math.floor(t * 3) % 2 ? 'G' : 'g') : 'r');
  }
  flag(lg: Ctx, px: number, py: number, lit: boolean, t: number) {
    lg.fillStyle = P.l; lg.fillRect(px + 7, py + 1, 1, 15);
    lg.fillStyle = P.d; lg.fillRect(px + 5, py + 14, 5, 2);
    if (lit) {
      for (let x = 0; x < 7; x++) { const w = Math.round(Math.sin(t * 6 + x * 0.8)); lg.fillStyle = P[x === 6 ? 'g' : 'G']; lg.fillRect(px + 8 + x, py + 2 + w, 1, 5); }
      lg.fillStyle = P.Y; lg.fillRect(px + 6, py, 3, 2);
    } else { lg.fillStyle = P.d; lg.fillRect(px + 8, py + 2, 3, 7); lg.fillRect(px + 11, py + 4, 1, 4); }
  }
  portal(lg: Ctx, px: number, py: number, t: number) {
    const cx = px + 8, cy = py + 2;
    for (let r = 9; r > 0; r -= 2) {
      lg.fillStyle = P[['M', 'm', 'C', 'w', 'b'][(r + Math.floor(t * 10)) % 5]];
      for (let dy = -r; dy <= r; dy++) { const hw = Math.floor(Math.sqrt(r * r - dy * dy) * 0.75); lg.fillRect(cx - hw, cy + dy, hw * 2, 1); }
    }
  }

  items(lg: Ctx, g: Game, cx: number, t: number) {
    for (const it of g.items) {
      if (it.taken || it.x < cx - 32 || it.x > cx + this.vw + 16) continue;
      if (it.k === 'H') {
        const im = this.sprite('H');
        lg.drawImage(im, it.x + 2, it.y + 16 - im.height);
        if (Math.floor(t * 2) % 2) { lg.fillStyle = P.w; lg.fillRect(it.x - 5, it.y - 15, 25, 9); lg.fillRect(it.x + 2, it.y - 6, 3, 2); pixText(lg, 'HELP!', it.x - 4, it.y - 13, 'r'); }
        continue;
      }
      const im = this.sprite(it.k), bob = Math.round(Math.sin(t * 3 + it.bob) * 1.5);
      lg.drawImage(im, it.x + 8 - (im.width >> 1), it.y + 8 - (im.height >> 1) + bob);
    }
  }
  sprite(k: string) { let c = SPRITES.get(k); if (!c) { c = fromRows(ITEMS[k] ?? ITEMS.$); SPRITES.set(k, c); } return c; }

  bombs(lg: Ctx, g: Game, t: number) {
    for (const b of g.bombs) {
      const x = Math.round(b.x), y = Math.round(b.y);
      if (b.k === 'grenade') { lg.fillStyle = P.g; lg.fillRect(x, y + 1, 6, 5); lg.fillStyle = P.G; lg.fillRect(x + 1, y + 1, 2, 2); lg.fillStyle = P.d; lg.fillRect(x + 2, y - 1, 2, 2); if (Math.floor(t * 16) % 2) { lg.fillStyle = P.Y; lg.fillRect(x + 4, y - 2, 1, 1); } }
      else { lg.fillStyle = P.k; lg.fillRect(x, y + 2, 8, 2); lg.fillStyle = P.d; lg.fillRect(x + 1, y, 6, 2); lg.fillStyle = P[b.armed ? (Math.floor(t * 5) % 2 ? 'R' : 'r') : 'l']; lg.fillRect(x + 3, y - 1, 2, 1); }
    }
  }

  shots(lg: Ctx, g: Game, t: number) {
    for (const s of g.shots) {
      const x = Math.round(s.x), y = Math.round(s.y);
      switch (s.k) {
        case 'pistol': lg.fillStyle = P.Y; lg.fillRect(x, y, 5, 2); lg.fillStyle = P.w; lg.fillRect(s.vx > 0 ? x + 3 : x, y, 2, 1); break;
        case 'rapid': lg.fillStyle = P.Y; lg.fillRect(x, y, 4, 1); lg.fillStyle = P.n; lg.fillRect(s.vx > 0 ? x - 2 : x + 4, y, 2, 1); break;
        case 'plasma': {
          const f = Math.floor(t * 20) % 2;
          lg.fillStyle = P.b; lg.fillRect(x - (s.vx > 0 ? 8 : -4), y - 1, 8, 4);
          lg.fillStyle = P.C; lg.fillRect(x - 1, y - 2 - f, 7, 6 + f * 2);
          lg.fillStyle = P.w; lg.fillRect(x + 1, y, 3, 2);
          break;
        }
        case 'laser': lg.fillStyle = P.R; lg.fillRect(x - 6, y - 1, 14, 3); lg.fillStyle = P.w; lg.fillRect(x - 6, y, 14, 1); break;
        default: lg.fillStyle = P.r; lg.fillRect(x - 1, y - 1, 5, 5); lg.fillStyle = s.lob ? P.R : P.Y; lg.fillRect(x, y, 3, 3);
      }
    }
  }

  boom(lg: Ctx, x: number, y: number, r0: number, left: number) {
    const life = r0 > 30 ? 0.4 : 0.45, k = 1 - Math.max(0, left) / life, r = Math.round(r0 * (0.35 + 0.65 * k));
    const rings: [number, string][] = k < 0.4 ? [[r, 'R'], [r * 0.75, 'Y'], [r * 0.4, 'w']] : k < 0.75 ? [[r, 'n'], [r * 0.8, 'R'], [r * 0.5, 'Y']] : [[r, 'd'], [r * 0.7, 'n']];
    for (const [rr, c] of rings) { const R2 = Math.round(rr); lg.fillStyle = P[c]; for (let dy = -R2; dy <= R2; dy++) { const hw = Math.floor(Math.sqrt(R2 * R2 - dy * dy)); if (hash(dy, R2) < 0.15 && k > 0.5) continue; lg.fillRect(Math.round(x) - hw, Math.round(y) + dy, hw * 2, 1); } }
  }

  // ---------------------------------------------------------------- the agent
  hero(lg: Ctx, g: Game, t: number, dt: number) {
    const p = g.hero;
    if (g.events.includes('shoot') || g.events.includes('plasma')) this.shootT = 0.06;
    this.shootT -= dt;
    if (p.inv > 0 && !p.dead && Math.floor(t * 14) % 2) return;
    const x0 = Math.round(p.x), y0 = Math.round(p.y), f = p.face;
    const glow = p.power > 0 && Math.floor(t * 12) % 2;
    const map: Record<string, string> = glow ? { g: 'M', G: 'w', r: 'Y', R: 'w', n: 'm', S: 'M', s: 'Y' } : {};
    const cmds: Rect[] = [];
    const R = (rx: number, ry: number, w: number, h: number, c: string) => { cmds.push([f > 0 ? x0 + rx : x0 + HERO_W - rx - w, y0 + ry, w, h, map[c] ?? c]); };
    if (p.dead) {
      if (p.dead > 1.2) { for (const [rx, ry, w, h] of [[2, 0, 6, 7], [1, 8, 8, 7], [2, 15, 6, 7]]) R(rx, ry, w, h, Math.floor(t * 20) % 2 ? 'w' : 'R'); }
      else { R(-5, 19, 4, 3, 'k'); R(-1, 19, 6, 3, 'n'); R(5, 18, 7, 4, 'g'); R(12, 17, 5, 5, 's'); R(12, 16, 5, 1, 'r'); R(16, 17, 1, 3, 'r'); R(14, 19, 2, 1, 'k'); }
      outlined(lg, cmds);
      return;
    }
    const plasma = g.plasma > 0, rapid = !plasma && g.rapid > 0;
    if (p.crouch) {
      // down on one knee, gun level with a slug's head
      R(2, -1, 6, 1, 'r'); R(3, -1, 3, 1, 'R'); R(1, 0, 7, 1, 'r');
      R(2, 1, 1, 2, 'k'); R(3, 1, 5, 4, 's'); R(4, 2, 4, 1, 'k'); R(7, 2, 1, 1, 'n'); R(4, 4, 3, 1, 'S');
      R(1, 4, 7, 4, 'g'); R(2, 4, 2, 3, 'G'); R(2, 4, 1, 1, 'k'); R(4, 5, 1, 1, 'k'); R(6, 6, 1, 1, 'k'); R(5, 5, 1, 1, 'Y');
      R(1, 7, 8, 1, 'k');
      R(5, 7, 5, 2, 'n'); R(8, 9, 3, 1, 'k'); R(1, 8, 4, 1, 'n'); R(0, 9, 5, 1, 'k');
      R(4, 3, 2, 1, 'n'); R(6, 3, 6, 2, plasma ? 'b' : 'd'); R(6, 3, 6, 1, plasma ? 'C' : 'l'); R(12, 4, rapid ? 4 : 3, 1, 'l'); R(9, 5, 2, 1, 'k'); R(5, 5, 3, 1, 's');
      outlined(lg, cmds);
      if (this.shootT > 0) { const c = plasma ? 'C' : 'Y', o = rapid ? 1 : 0; R(15 + o, 3, 2, 3, c); R(17 + o, 4, 1, 1, c); R(15 + o, 4, 2, 1, 'w'); }
      if (p.power > 0) { lg.fillStyle = P[Math.floor(t * 10) % 2 ? 'Y' : 'w']; for (let i = 0; i < 3; i++) { const a = t * 6 + (i * Math.PI * 2) / 3; lg.fillRect(Math.round(x0 + 5 + Math.cos(a) * 9), Math.round(y0 + 5 + Math.sin(a) * 7), 1, 1); } }
      return;
    }
    // legs
    const air = !p.ground, run = Math.abs(p.vx) > 25 && !air, ph = Math.floor(Math.abs(p.x) / 7) % 4;
    if (air && p.vy < 0) { R(2, 15, 3, 3, 'n'); R(1, 18, 3, 2, 'n'); R(0, 19, 4, 2, 'k'); R(5, 15, 3, 2, 'n'); R(7, 16, 3, 2, 'n'); R(8, 18, 4, 2, 'k'); }
    else if (air) { R(2, 15, 3, 5, 'n'); R(1, 20, 4, 2, 'k'); R(5, 15, 3, 4, 'n'); R(5, 15, 1, 4, 'S'); R(6, 19, 4, 2, 'k'); }
    else if (run) {
      if (ph === 0) { R(2, 15, 3, 3, 'n'); R(0, 18, 3, 2, 'n'); R(-1, 20, 4, 2, 'k'); R(5, 15, 3, 3, 'n'); R(5, 15, 1, 3, 'S'); R(7, 18, 3, 2, 'n'); R(7, 20, 4, 2, 'k'); }
      else if (ph === 1) { R(2, 15, 3, 2, 'n'); R(1, 17, 3, 2, 'n'); R(0, 19, 3, 1, 'k'); R(4, 15, 3, 5, 'n'); R(4, 15, 1, 5, 'S'); R(4, 20, 4, 2, 'k'); }
      else if (ph === 2) { R(4, 15, 3, 3, 'n'); R(6, 18, 3, 2, 'n'); R(6, 20, 4, 2, 'k'); R(3, 15, 3, 3, 'n'); R(3, 15, 1, 3, 'S'); R(1, 18, 3, 2, 'n'); R(0, 20, 4, 2, 'k'); }
      else { R(3, 15, 3, 5, 'n'); R(3, 20, 4, 2, 'k'); R(5, 15, 3, 2, 'n'); R(5, 15, 1, 2, 'S'); R(6, 17, 3, 2, 'n'); R(6, 19, 4, 1, 'k'); }
    } else { R(2, 15, 3, 5, 'n'); R(5, 15, 3, 5, 'n'); R(5, 15, 1, 5, 'S'); R(1, 20, 4, 2, 'k'); R(5, 20, 4, 2, 'k'); }
    // body
    R(0, 8, 1, 1, 'g'); R(0, 9, 1, 4, 's');
    R(1, 8, 8, 6, 'g'); R(2, 9, 2, 4, 'G');
    for (let i = 0; i < 6; i++) { R(2 + i, 8 + i, 1, 1, 'k'); if (i % 2) R(3 + i, 8 + i, 1, 1, 'Y'); }
    R(1, 14, 8, 1, 'k'); R(5, 14, 1, 1, 'Y');
    // head: beret, shades, jaw
    R(2, 0, 6, 1, 'r'); R(3, 0, 3, 1, 'R'); R(1, 1, 7, 1, 'r'); R(1, 2, 1, 1, 'r');
    R(2, 2, 1, 3, 'k'); R(3, 2, 5, 5, 's'); R(4, 3, 4, 1, 'k'); R(7, 3, 1, 1, 'n'); R(3, 5, 1, 2, 'S'); R(6, 5, 2, 1, 'S'); R(4, 7, 3, 1, 'S');
    // the gun
    R(4, 10, 2, 1, 'n'); R(6, 9, 6, 2, plasma ? 'b' : 'd'); R(6, 9, 6, 1, plasma ? 'C' : 'l'); R(12, 10, rapid ? 4 : 3, 1, 'l'); R(9, 11, 2, 2, 'k');
    R(6, 8, 2, 2, 'g'); R(5, 11, 3, 1, 's');
    outlined(lg, cmds);
    if (this.shootT > 0) { const c = plasma ? 'C' : 'Y'; R(15 + (rapid ? 1 : 0), 9, 2, 3, c); R(17 + (rapid ? 1 : 0), 10, 1, 1, c); R(15 + (rapid ? 1 : 0), 10, 2, 1, 'w'); }
    if (p.power > 0) { lg.fillStyle = P[Math.floor(t * 10) % 2 ? 'Y' : 'w']; for (let i = 0; i < 3; i++) { const a = t * 6 + (i * Math.PI * 2) / 3; lg.fillRect(Math.round(x0 + 5 + Math.cos(a) * 9), Math.round(y0 + 11 + Math.sin(a) * 12), 1, 1); } }
  }

  // ---------------------------------------------------------------- the mutants
  enemy(lg: Ctx, e: Ent, t: number, g: Game) {
    const x0 = Math.round(e.x), y0 = Math.round(e.y), f = e.face >= 0 ? 1 : -1, white = e.flash > 0;
    const cmds: Rect[] = [];
    const R = (rx: number, ry: number, w: number, h: number, c: string) => { cmds.push([f > 0 ? x0 + rx : x0 + e.w - rx - w, y0 + ry, w, h, white ? 'w' : c]); };
    const tt = t + e.x * 0.01;
    switch (e.k) {
      case 'slug': {
        const wob = Math.floor(tt * 5) % 2;
        R(0, 6, 14, 4, 'm'); R(1, 4 - wob, 11, 2 + wob, 'm'); R(2, 3 - wob, 8, 1, 'M'); R(0, 9, 14, 1, 'b');
        R(3, 6, 2, 1, 'M'); R(7, 7, 2, 1, 'M'); R(11, 6, 3, 1, 'M');
        R(10, 1, 1, 4, 'm'); R(12, 0, 1, 5, 'm'); R(9, -1, 2, 2, 'Y'); R(12, -2, 2, 2, 'Y'); R(10, -1, 1, 1, 'k'); R(13, -2, 1, 1, 'k'); R(12, 8, 2, 1, 'k');
        break;
      }
      case 'roach': {
        const ph = Math.floor(tt * 16) % 2;
        R(1, 2, 11, 4, 'n'); R(2, 1, 8, 1, 'n'); R(3, 2, 5, 1, 'S'); R(2, 3, 1, 2, 'S'); R(6, 1, 1, 5, 'k');
        R(11, 3, 3, 3, 'k'); R(13, 1, 1, 2, 'k'); R(14, 0, 2, 1, 'k'); R(12, 3, 1, 1, 'R');
        for (const [i, lx] of [3, 6, 9].entries()) R(lx + ((i + ph) % 2 ? 1 : -1), 6, 1, 2, 'k');
        break;
      }
      case 'hopper': {
        if (!e.ground) { R(1, 9, 2, 4, 'g'); R(11, 9, 2, 4, 'g'); R(0, 12, 3, 1, 'G'); R(11, 12, 3, 1, 'G'); }
        else { R(0, 8, 3, 3, 'g'); R(11, 8, 3, 3, 'g'); R(0, 11, 4, 1, 'G'); R(10, 11, 4, 1, 'G'); }
        R(2, 3, 10, 6, 'g'); R(3, 2, 8, 1, 'g'); R(3, 3, 5, 1, 'G'); R(4, 7, 6, 2, 'Y');
        R(3, 0, 3, 3, 'w'); R(8, 0, 3, 3, 'w'); R(5, 1, 1, 1, 'k'); R(10, 1, 1, 1, 'k'); R(7, 5, 5, 1, 'r');
        break;
      }
      case 'turret': {
        R(0, 10, 14, 4, 'd'); R(0, 10, 14, 1, 'l'); R(1, 13, 12, 1, 'k');
        R(2, 4, 10, 6, 'l'); R(3, 3, 8, 1, 'l'); R(3, 4, 3, 2, 'w'); R(2, 9, 10, 1, 'd');
        R(11, 6, 5, 2, 'd'); R(15, 6, 1, 2, 'k'); R(6, 5, 2, 2, Math.floor(tt * 4) % 2 ? 'R' : 'r');
        break;
      }
      case 'mech': {
        const ph = Math.floor(tt * 5) % 2;
        R(2, 16, 3, 6 - ph, 'd'); R(9, 16, 3, 5 + ph, 'd'); R(1, 22 - ph, 5, 2, 'k'); R(8, 21 + ph, 5, 2, 'k');
        R(2, 15, 10, 2, 'd'); R(0, 8, 2, 5, 'd');
        R(1, 7, 12, 8, 'l'); R(1, 7, 12, 1, 'w'); R(1, 14, 12, 1, 'd'); R(4, 9, 5, 4, 'd'); R(6, 10, 2, 2, Math.floor(tt * 3) % 2 ? 'R' : 'r');
        R(4, 1, 6, 6, 'l'); R(4, 3, 6, 2, 'k'); R(6, 3, 4, 1, 'R'); R(6, 0, 1, 1, 'Y');
        R(10, 9, 6, 3, 'd'); R(14, 10, 3, 1, 'k');
        break;
      }
      case 'wasp': {
        const flap = Math.floor(tt * 24) % 2;
        if (flap) { R(4, -1, 6, 3, 'C'); R(4, -1, 6, 1, 'w'); } else { R(3, 2, 8, 2, 'C'); R(3, 2, 8, 1, 'w'); }
        for (let i = 0; i < 4; i++) R(1 + i * 2, 4, 2, 5, i % 2 ? 'k' : 'Y');
        R(0, 7, 1, 1, 'k'); R(9, 4, 2, 4, 'n'); R(11, 3, 3, 4, 'k'); R(12, 4, 2, 2, 'R'); R(9, 8, 1, 2, 'k'); R(11, 8, 1, 2, 'k');
        break;
      }
      case 'boss': {
        const roll = Math.floor(e.x / 2) % 4;
        R(0, 30, 56, 10, 'd'); R(1, 31, 54, 8, 'k');
        for (let i = 0; i < 6; i++) { R(3 + i * 9, 32, 6, 6, 'l'); R(5 + i * 9, 34, 2, 2, 'd'); }
        for (let k = 0; k < 14; k++) { const tx = (k * 4 + roll) % 56; R(tx, 30, 2, 1, 'l'); R(55 - tx, 39, 2, 1, 'l'); }
        R(3, 18, 50, 12, 'r'); R(3, 18, 50, 1, 'R'); R(3, 29, 50, 1, 'k');
        for (let i = 0; i < 4; i++) R(6 + i * 7, 21, 1, 1, 'R');
        R(36, 19, 14, 10, 'w'); R(37, 18, 12, 1, 'w'); R(38, 21, 4, 3, 'k'); R(44, 21, 4, 3, 'k');
        const eye = Math.floor(tt * 4) % 2 ? 'R' : 'Y'; R(39, 22, 2, 1, eye); R(45, 22, 2, 1, eye);
        R(42, 25, 2, 2, 'k'); R(38, 27, 10, 2, 'w'); for (let i = 0; i < 5; i++) R(39 + i * 2, 27, 1, 2, 'k');
        R(48, 21, 10, 4, 'd'); R(48, 21, 10, 1, 'l'); R(57, 20, 2, 6, 'k');
        R(10, 17, 24, 2, 'l'); R(12, 6, 20, 11, 'c'); R(14, 4, 16, 2, 'c'); R(18, 2, 8, 2, 'c'); R(15, 6, 3, 5, 'C');
        R(19, 7, 8, 7, 'G'); R(20, 9, 6, 2, 'k'); R(21, 9, 1, 1, 'R'); R(24, 9, 1, 1, 'R'); R(21, 12, 4, 1, 'g'); R(22, 6, 2, 1, 'G');
        if (e.hp < 15 && Math.random() < 0.3) this.parts.push({ x: e.x + 8 + Math.random() * 40, y: e.y + 18, vx: (Math.random() - 0.5) * 20, vy: -30, t: 0.8, c: Math.random() < 0.5 ? 'd' : 'l', grav: -10, s: 2 });
        // the health bar over the tank
        outlined(lg, cmds); cmds.length = 0;
        if (!g.done) { const w = Math.round((e.hp / 40) * 40); lg.fillStyle = P.k; lg.fillRect(x0 + 7, y0 - 8, 42, 4); lg.fillStyle = P[e.hp < 15 ? 'R' : 'Y']; lg.fillRect(x0 + 8, y0 - 7, w, 2); }
        break;
      }
    }
    outlined(lg, cmds);
  }
}

/** a still picture of a level's opening for the title screen */
export function preview(c: Cv, g: Game) {
  const out = c.getContext('2d');
  if (!out) return;
  const r = new Renderer(g.def.theme);
  r.resize((c.width / c.height) * VH);
  r.draw(out, c.width, c.height, g, 0.3, 0);
}
