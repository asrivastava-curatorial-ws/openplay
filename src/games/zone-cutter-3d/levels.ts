/** Zone Cutter 3D content: eight 3D worlds, obstacle patterns, 40 Classic levels, 30 Challenges,
 *  Survival waves and Free play. All names and designs are OpenPlay's own. */

export type MonK = 'ball' | 'fast' | 'big' | 'eater' | 'mine' | 'hunter' | 'flyer';
export type Pattern = 'cross' | 'pillars' | 'ring' | 'wall' | 'walls' | 'diag' | 'frame' | 'islands' | 'maze' | 'h' | 'diamond' | 'dots' | 'rooms' | 'comb' | 'spiral';
export interface LevelDef { name: string; theme: number; goal: number; time: number; mons: Partial<Record<MonK, number>>; speed: number; pattern?: Pattern; seed: number }

/** land monsters roll from cell to cell over the land you have claimed (never onto the safe rim);
 *  air monsters fly over the whole field and dive at you; the rest bounce around the sea */
export const MON_INFO: Record<MonK, { name: string; land: boolean; air?: boolean; r: number; speed: number; col: string; blurb: string }> = {
  ball: { name: 'Sea ball', land: false, r: 0.45, speed: 7, col: '#f85149', blurb: 'bounces around the sea' },
  fast: { name: 'Fast ball', land: false, r: 0.36, speed: 11, col: '#ff9b3d', blurb: 'smaller and much quicker' },
  big: { name: 'Big ball', land: false, r: 0.95, speed: 4.5, col: '#b62324', blurb: 'slow, but it fills a lot of sea' },
  eater: { name: 'Eater', land: false, r: 0.5, speed: 6, col: '#3fb950', blurb: 'bites chunks out of your land' },
  mine: { name: 'Crawler cube', land: true, r: 0.42, speed: 3.4, col: '#e3b341', blurb: 'rolls across the land you have claimed' },
  hunter: { name: 'Hunter cube', land: true, r: 0.42, speed: 2.7, col: '#a371f7', blurb: 'rolls across your land towards you' },
  flyer: { name: 'Hornet drone', land: false, air: true, r: 0.5, speed: 4, col: '#ff7b72', blurb: 'flies over the field and dives at you' },
};
export const MON_ORDER: MonK[] = ['ball', 'fast', 'big', 'eater', 'mine', 'hunter', 'flyer'];

export interface Theme {
  name: string; sky: [string, string]; fog: string; ground: string; frame: string; land: string; land2: string; sea: string; seaLine: string; trail: string;
  ball?: string; glow: number; decor: 'ice' | 'dunes' | 'rocks' | 'space' | 'trees' | 'palms' | 'towers' | 'columns'; light: number;
}
export const THEMES: Theme[] = [
  { name: 'Polar Station', sky: ['#0b1d33', '#7fa9d1'], fog: '#5a83ad', ground: '#dfe9f3', frame: '#7d93aa', land: '#e8f1fa', land2: '#d3e3f2', sea: '#0a3d6b', seaLine: '#2f81f7', trail: '#58a6ff', glow: 0.15, decor: 'ice', light: 1.3 },
  { name: 'Desert Oasis', sky: ['#6b3e16', '#f6c27a'], fog: '#d9a463', ground: '#d8b27a', frame: '#9c7444', land: '#ecca93', land2: '#dfb97f', sea: '#0f6e6a', seaLine: '#39c5cf', trail: '#ffd166', glow: 0.15, decor: 'dunes', light: 1.35 },
  { name: 'Lava Fields', sky: ['#120303', '#5c1a0a'], fog: '#3a0f08', ground: '#2b2220', frame: '#4a3b36', land: '#6a5a52', land2: '#5a4b44', sea: '#8a1c00', seaLine: '#ff7b00', trail: '#ffe08a', ball: '#fff3b0', glow: 0.9, decor: 'rocks', light: 0.9 },
  { name: 'Orbit', sky: ['#02030a', '#1b1f3b'], fog: '#0b0d1c', ground: '#11131f', frame: '#3a3f5c', land: '#9aa2c6', land2: '#848cb0', sea: '#060818', seaLine: '#a371f7', trail: '#d2a8ff', glow: 0.5, decor: 'space', light: 1.1 },
  { name: 'Rain Forest', sky: ['#0d2b1a', '#7fbf8d'], fog: '#4c8a5f', ground: '#2f5d33', frame: '#4b3a24', land: '#6db567', land2: '#5ea45a', sea: '#1f4f4a', seaLine: '#56d364', trail: '#f2cc60', glow: 0.2, decor: 'trees', light: 1.25 },
  { name: 'Coral Bay', sky: ['#0b4d78', '#a8e6ff'], fog: '#6cc0e3', ground: '#f3e2b8', frame: '#c9a96b', land: '#f8ebc8', land2: '#efdcae', sea: '#0077b6', seaLine: '#90e0ef', trail: '#ff6b6b', glow: 0.2, decor: 'palms', light: 1.35 },
  { name: 'Neon Grid', sky: ['#05010f', '#2a0a3d'], fog: '#14051f', ground: '#0a0612', frame: '#ff2bd6', land: '#2c1a4d', land2: '#36205d', sea: '#02000a', seaLine: '#00e5ff', trail: '#ff2bd6', glow: 0.8, decor: 'towers', light: 1 },
  { name: 'Ancient Ruins', sky: ['#2b2a3a', '#c4b493'], fog: '#857c68', ground: '#6b6450', frame: '#5a5140', land: '#c2b28f', land2: '#b2a17d', sea: '#2d4a3e', seaLine: '#8fbc8f', trail: '#e3b341', glow: 0.2, decor: 'columns', light: 1.2 },
];

/** obstacles: extra land inside the sea at the start of a level */
export function applyPattern(grid: Uint8Array, W: number, H: number, B: number, p: Pattern, f: () => number) {
  const set = (x: number, y: number) => { if (x >= B && y >= B && x < W - B && y < H - B) grid[y * W + x] = 1; };
  const rect = (x0: number, y0: number, w: number, h: number) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) set(x, y); };
  const cx = W >> 1, cy = H >> 1;
  switch (p) {
    case 'cross': rect(cx - 1, cy - 9, 2, 18); rect(cx - 15, cy - 1, 30, 2); break;
    case 'pillars': for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) rect(cx + i * 16 - 1, cy + j * 10 - 1, 3, 3); break;
    case 'ring': {
      const x0 = cx - 15, x1 = cx + 14, y0 = cy - 9, y1 = cy + 8;
      for (let x = x0; x <= x1; x++) if (Math.abs(x - cx) > 2) { set(x, y0); set(x, y1); }
      for (let y = y0; y <= y1; y++) if (Math.abs(y - cy) > 1) { set(x0, y); set(x1, y); }
      break;
    }
    case 'wall': for (let y = B; y < H - B; y++) if (Math.abs(y - cy) > 2) set(cx, y); break;
    case 'walls': for (let y = B; y < H - B; y++) { if (y < H - B - 6) set((W / 3) | 0, y); if (y > B + 5) set(((2 * W) / 3) | 0, y); } break;
    case 'diag': for (let k = 0; k < 7; k++) { rect(6 + k * 7, 5 + k * 4, 3, 3); rect(W - 9 - k * 7, 5 + k * 4, 3, 3); } break;
    case 'frame': {
      const m = 8;
      for (let x = m; x < W - m; x++) if (x > m + 3 && x < W - m - 4) { set(x, m); set(x, H - m - 1); }
      for (let y = m; y < H - m; y++) if (y > m + 3 && y < H - m - 4) { set(m, y); set(W - m - 1, y); }
      break;
    }
    case 'islands': for (let k = 0; k < 11; k++) rect(B + 4 + Math.floor(f() * (W - 2 * B - 12)), B + 4 + Math.floor(f() * (H - 2 * B - 12)), 2 + Math.floor(f() * 3), 2 + Math.floor(f() * 3)); break;
    case 'maze': for (const [y, left] of [[(H / 4) | 0, true], [(H / 2) | 0, false], [((3 * H) / 4) | 0, true]] as const) for (let x = B; x < W - B; x++) if (left ? x > B + 6 : x < W - B - 7) set(x, y); break;
    case 'h': rect(cx - 12, cy - 9, 2, 18); rect(cx + 10, cy - 9, 2, 18); rect(cx - 10, cy - 1, 20, 2); break;
    case 'diamond':
      for (let y = B; y < H - B; y++) for (let x = B; x < W - B; x++) { const d = Math.abs(x - cx) / 16 + Math.abs(y - cy) / 10; if (d > 0.93 && d < 1.07 && Math.abs(x - cx) > 2 && Math.abs(y - cy) > 1) set(x, y); }
      break;
    case 'dots': for (let y = B + 5; y < H - B - 4; y += 6) for (let x = B + 5; x < W - B - 4; x += 7) rect(x, y, 2, 2); break;
    case 'rooms':
      for (let y = B; y < H - B; y++) if (Math.abs(y - (cy - 9)) > 1 && Math.abs(y - (cy + 9)) > 1) set(cx, y);
      for (let x = B; x < W - B; x++) if (Math.abs(x - (cx - 14)) > 1 && Math.abs(x - (cx + 14)) > 1) set(x, cy);
      break;
    case 'comb': for (let x = B + 6; x < W - B - 5; x += 6) for (let y = B; y < B + 14; y++) set(x, y); break;
    case 'spiral': {
      let x0 = B + 5, y0 = B + 4, x1 = W - B - 6, y1 = H - B - 5;
      for (let k = 0; k < 3 && x1 - x0 > 8 && y1 - y0 > 6; k++) {
        for (let x = x0; x <= x1; x++) set(x, y0);
        for (let y = y0; y <= y1; y++) set(x1, y);
        for (let x = x0 + 4; x <= x1; x++) set(x, y1);
        for (let y = y0 + 4; y <= y1; y++) set(x0, y);
        x0 += 4; y0 += 4; x1 -= 4; y1 -= 4;
      }
      break;
    }
  }
}

const PATS: Pattern[] = ['cross', 'pillars', 'ring', 'wall', 'islands', 'diag', 'frame', 'dots', 'h', 'maze', 'diamond', 'rooms', 'comb', 'spiral', 'walls'];
export const CLASSIC_LEVELS = 40;

export function classicDef(n: number): LevelDef {
  // a new kind of monster arrives on levels 1, 3, 4, 5, 6, 7 and 10, then the numbers grow
  const mons: LevelDef['mons'] = {
    ball: Math.min(7, 2 + Math.floor((n - 1) / 3)),
    mine: n >= 3 ? Math.min(4, 1 + Math.floor((n - 3) / 6)) : 0,
    fast: n >= 4 ? Math.min(3, 1 + Math.floor((n - 4) / 7)) : 0,
    big: n >= 5 && n % 4 === 1 ? 1 : 0,
    flyer: n >= 6 ? Math.min(2, 1 + Math.floor((n - 6) / 14)) : 0,
    eater: n >= 7 ? Math.min(3, 1 + Math.floor((n - 7) / 8)) : 0,
    hunter: n >= 10 ? Math.min(2, 1 + Math.floor((n - 10) / 10)) : 0,
  };
  return {
    name: `Level ${n}`, theme: (n - 1) % THEMES.length, goal: n < 10 ? 0.75 : n < 25 ? 0.78 : 0.8, time: Math.min(210, 120 + n * 4), mons,
    speed: Math.min(1.55, 1 + (n - 1) * 0.022), pattern: n % 3 === 0 ? PATS[(n / 3 - 1) % PATS.length] : undefined, seed: n * 7919,
  };
}

/** Survival: one life, no clock, and every wave brings more monsters */
export function survivalDef(n: number): LevelDef {
  return {
    name: `Wave ${n}`, theme: (n * 3) % THEMES.length, goal: 0.7, time: Infinity,
    mons: { ball: Math.min(8, 2 + n), mine: Math.min(5, Math.floor(n / 2)), fast: Math.min(4, Math.floor(n / 3)), eater: Math.min(3, Math.floor(n / 4)), hunter: Math.min(3, Math.floor(n / 5)), big: n % 3 === 0 ? 1 : 0, flyer: Math.min(3, Math.floor(n / 3)) },
    speed: Math.min(1.7, 1 + n * 0.04), pattern: n % 2 === 0 ? PATS[(n / 2) % PATS.length] : undefined, seed: n * 104729,
  };
}

type C = [string, Pattern | undefined, LevelDef['mons'], number?, number?, number?];
const CH: C[] = [
  ['Calm Waters', undefined, { ball: 2 }, 0.9],
  ['The Cross', 'cross', { ball: 3 }],
  ['Pillars of Ice', 'pillars', { ball: 3, mine: 1 }],
  ['Ring Road', 'ring', { ball: 2, fast: 1 }],
  ['Divided', 'wall', { ball: 4 }],
  ['Archipelago', 'islands', { ball: 3, mine: 1 }],
  ['Big Trouble', undefined, { big: 2, ball: 1 }],
  ['Rush Hour', undefined, { fast: 3 }],
  ['Minefield', 'dots', { ball: 2, mine: 3 }],
  ['The Eater', 'frame', { ball: 2, eater: 1 }],
  ['Hunted', undefined, { ball: 3, hunter: 1 }],
  ['Diagonals', 'diag', { ball: 4, fast: 1 }],
  ['Twin Walls', 'walls', { ball: 4, mine: 1 }],
  ['The Maze', 'maze', { ball: 3, fast: 1 }],
  ['Diamond', 'diamond', { ball: 4, mine: 2 }],
  ['Four Rooms', 'rooms', { ball: 4, eater: 1 }],
  ['The Comb', 'comb', { ball: 3, fast: 2 }],
  ['Spiral', 'spiral', { ball: 3, hunter: 1 }],
  ['Hungry Sea', 'islands', { eater: 3, ball: 1 }],
  ['Giants', 'pillars', { big: 3 }],
  ['Air Raid', 'cross', { ball: 3, flyer: 2 }],
  ['Night Patrol', 'ring', { ball: 3, hunter: 1, flyer: 1 }],
  ['Overcrowded', undefined, { ball: 8 }, 1, 0.72],
  ['H Block', 'h', { ball: 4, fast: 2, mine: 2 }],
  ['Gnawing', 'frame', { eater: 2, fast: 2 }],
  ['Fortress', 'rooms', { big: 1, ball: 3, mine: 2, hunter: 1, flyer: 1 }],
  ['Whirlpool', 'spiral', { fast: 3, eater: 1 }],
  ['Pressure', 'walls', { ball: 5, mine: 3 }, 1.05, 0.75, 110],
  ['Chaos', 'dots', { ball: 4, fast: 2, eater: 1, mine: 2, hunter: 1, flyer: 1 }, 1.1],
  ['Final Frontier', 'diamond', { ball: 5, fast: 3, big: 1, eater: 2, mine: 2, hunter: 2, flyer: 2 }, 1.15, 0.8, 200],
];
// worlds that suit each challenge's name: 0 polar, 1 desert, 2 lava, 3 orbit, 4 forest, 5 coral, 6 neon, 7 ruins
const CH_THEME = [5, 7, 0, 6, 1, 5, 2, 6, 1, 4, 3, 7, 0, 7, 6, 1, 4, 3, 5, 2, 6, 3, 4, 0, 4, 7, 5, 2, 6, 3];
export const CHALLENGES: LevelDef[] = CH.map(([name, pattern, mons, speed = 1, goal = 0.75, time = 150], i) => ({ name, pattern, mons, speed: speed + i * 0.008, goal, time, theme: CH_THEME[i], seed: 31337 + i * 911 }));

export interface FreeOpts { mons: Partial<Record<MonK, number>>; speed: number; goal: number; timer: boolean; theme: number }
export const FREE_DEFAULT: FreeOpts = { mons: { ball: 3, mine: 1 }, speed: 1, goal: 0.75, timer: false, theme: -1 };
export function freeDef(o: FreeOpts, n: number): LevelDef {
  return { name: `Free play ${n}`, theme: o.theme >= 0 ? o.theme : (n - 1) % THEMES.length, goal: o.goal, time: o.timer ? 150 : Infinity, mons: o.mons, speed: o.speed, pattern: n > 1 ? PATS[(n * 5) % PATS.length] : undefined, seed: n * 4243 };
}
