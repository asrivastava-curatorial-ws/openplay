/** Snake Arena 3D rules, in the spirit of AxySnake: the snake turns smoothly and goes anywhere, grows
 *  on fruit and mushrooms, and when it is long enough a friendly bird brings a key; eat the key and the
 *  garden gate opens. Stones are bad to eat, biting your own tail shortens you, bees steal food and
 *  dragonflies sting, and something lives in the dark parts of the woods. */

export type Theme = 'meadow' | 'forest' | 'desert' | 'autumn' | 'night';
export type Kind = 'grass' | 'python' | 'cobra';
export const SNAKES: Record<Kind, { name: string; blurb: string; speed: number; turn: number; start: number; score: number; tough: boolean; colors: [string, string, string] }> = {
  grass: { name: 'Grass Snake', blurb: 'Quick to turn — the all-rounder.', speed: 4.3, turn: 3.1, start: 6, score: 1, tough: false, colors: ['#4caf50', '#cddc39', '#1b5e20'] },
  python: { name: 'Python', blurb: 'Slow and long. Stones and stings hardly bother it.', speed: 3.5, turn: 2.4, start: 10, score: 1, tough: true, colors: ['#a1887f', '#ffcc80', '#4e342e'] },
  cobra: { name: 'Cobra', blurb: 'Fast and risky — scores half as much again.', speed: 5.1, turn: 2.7, start: 5, score: 1.5, tough: false, colors: ['#37474f', '#ffb300', '#212121'] },
};
export type ObK = 'tree' | 'stump' | 'rock' | 'hedge' | 'cactus' | 'pond';
export interface Ob { k: ObK; x: number; y: number; r: number; w?: number; h?: number }
export type Side = 'N' | 'E' | 'S' | 'W';
export interface LevelDef { name: string; theme: Theme; w: number; h: number; need: number; time: number; stones: number; bees: number; flies: number; foods: number; exit: Side; dark: [number, number, number][]; obs: (rand: () => number) => Ob[] }
export type FoodK = 'apple' | 'pear' | 'plum' | 'mushroom';
export interface Food { x: number; y: number; k: FoodK }
export type PrizeK = 'heart' | 'star' | 'clock';
export interface Prize { x: number; y: number; k: PrizeK; t: number }
export interface Bug { k: 'bee' | 'fly'; x: number; y: number; a: number; carry: Food | null; carryT: number; target: Food | null; phase: number }
export interface Bird { x: number; y: number; tx: number; ty: number; out: boolean; t: number }

// ------------------------------------------------------------------ levels
const row = (k: ObK, n: number, x0: number, y0: number, dx: number, dy: number, r: number): Ob[] => Array.from({ length: n }, (_, i) => ({ k, x: x0 + i * dx, y: y0 + i * dy, r }));
const hedge = (x: number, y: number, w: number, h: number): Ob => ({ k: 'hedge', x, y, r: 0, w, h });
const ring = (k: ObK, n: number, cx: number, cy: number, rad: number, r: number, gap = -1): Ob[] => Array.from({ length: n }, (_, i) => i).filter((i) => i !== gap).map((i) => ({ k, x: cx + Math.cos((i / n) * Math.PI * 2) * rad, y: cy + Math.sin((i / n) * Math.PI * 2) * rad, r }));
const scatter = (rand: () => number, k: ObK, n: number, w: number, h: number, r: number, keep: [number, number, number][] = []): Ob[] => {
  const out: Ob[] = [];
  for (let t = 0; out.length < n && t < n * 40; t++) {
    const x = 3 + rand() * (w - 6), y = 3 + rand() * (h - 6);
    if (keep.some(([cx, cy, cr]) => Math.hypot(x - cx, y - cy) < cr) || out.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + r + 1.6)) continue;
    out.push({ k, x, y, r: r * (0.8 + rand() * 0.4) });
  }
  return out;
};
export const LEVELS: LevelDef[] = [
  { name: 'Garden Gate', theme: 'meadow', w: 30, h: 22, need: 12, time: 150, stones: 4, bees: 0, flies: 0, foods: 5, exit: 'N', dark: [], obs: (r) => [...scatter(r, 'stump', 5, 30, 22, 0.6, [[15, 18, 5], [15, 2, 4]])] },
  { name: 'Orchard Rows', theme: 'meadow', w: 32, h: 24, need: 16, time: 160, stones: 6, bees: 1, flies: 0, foods: 5, exit: 'E', dark: [], obs: () => [...row('tree', 5, 8, 6, 4, 0, 0.9), ...row('tree', 5, 8, 18, 4, 0, 0.9)] },
  { name: 'Hedge Maze', theme: 'meadow', w: 34, h: 24, need: 18, time: 170, stones: 6, bees: 2, flies: 0, foods: 6, exit: 'N', dark: [], obs: () => [hedge(9, 8, 8, 1.2), hedge(25, 8, 8, 1.2), hedge(17, 12, 1.2, 6), hedge(9, 17, 1.2, 7), hedge(25, 17, 1.2, 7)] },
  { name: 'Into the Woods', theme: 'forest', w: 34, h: 26, need: 20, time: 180, stones: 6, bees: 0, flies: 1, foods: 6, exit: 'W', dark: [[24, 8, 3.2], [12, 19, 3]], obs: (r) => scatter(r, 'tree', 14, 34, 26, 0.9, [[31, 13, 5], [3, 13, 4], [24, 8, 4.5], [12, 19, 4.5]]) },
  { name: 'Mushroom Ring', theme: 'forest', w: 32, h: 26, need: 22, time: 180, stones: 8, bees: 1, flies: 1, foods: 7, exit: 'S', dark: [[6, 6, 3], [26, 6, 3]], obs: () => [...ring('rock', 12, 16, 13, 6, 0.7, 3), ...row('tree', 3, 26, 18, 0, 3, 0.9)] },
  { name: 'Bee Meadow', theme: 'meadow', w: 36, h: 26, need: 24, time: 190, stones: 8, bees: 4, flies: 1, foods: 7, exit: 'E', dark: [], obs: (r) => [...scatter(r, 'stump', 6, 36, 26, 0.6, [[33, 13, 5], [3, 13, 4]]), { k: 'pond', x: 18, y: 13, r: 3 }] },
  { name: 'Desert Stones', theme: 'desert', w: 36, h: 26, need: 24, time: 190, stones: 14, bees: 0, flies: 2, foods: 6, exit: 'N', dark: [], obs: (r) => [...scatter(r, 'rock', 9, 36, 26, 0.9, [[18, 23, 5], [18, 2, 4]]), ...scatter(r, 'cactus', 6, 36, 26, 0.5, [[18, 23, 5], [18, 2, 4]])] },
  { name: 'Dry Riverbed', theme: 'desert', w: 38, h: 26, need: 26, time: 200, stones: 12, bees: 0, flies: 2, foods: 7, exit: 'E', dark: [], obs: () => [...row('rock', 7, 6, 8, 3.2, 0, 1.1), ...row('rock', 7, 9, 18, 3.2, 0, 1.1)] },
  { name: 'Autumn Lanes', theme: 'autumn', w: 36, h: 28, need: 26, time: 200, stones: 8, bees: 3, flies: 1, foods: 7, exit: 'S', dark: [[30, 6, 2.8]], obs: () => [hedge(12, 9, 14, 1.2), hedge(24, 19, 14, 1.2), ...row('tree', 4, 6, 4, 0, 6, 0.9)] },
  { name: 'Twisted Wood', theme: 'forest', w: 38, h: 28, need: 28, time: 210, stones: 8, bees: 1, flies: 2, foods: 8, exit: 'W', dark: [[10, 7, 3], [28, 7, 3], [19, 21, 3.4], [31, 21, 2.6]], obs: (r) => scatter(r, 'tree', 20, 38, 28, 0.9, [[35, 14, 5], [3, 14, 4], [10, 7, 4.3], [28, 7, 4.3], [19, 21, 4.7], [31, 21, 3.9]]) },
  { name: 'Night Garden', theme: 'night', w: 36, h: 28, need: 28, time: 210, stones: 10, bees: 3, flies: 2, foods: 8, exit: 'N', dark: [[8, 8, 3], [28, 8, 3], [18, 18, 2.6]], obs: () => [...ring('stump', 8, 18, 17, 5, 0.6, 2), hedge(8, 20, 1.2, 8), hedge(28, 20, 1.2, 8)] },
  { name: 'The Old Fortress', theme: 'autumn', w: 40, h: 30, need: 32, time: 240, stones: 12, bees: 3, flies: 3, foods: 9, exit: 'N', dark: [[6, 25, 3], [34, 25, 3]], obs: () => [hedge(20, 8, 20, 1.2), hedge(10, 15, 1.2, 12), hedge(30, 15, 1.2, 12), hedge(15, 21, 6, 1.2), hedge(25, 21, 6, 1.2), ...ring('rock', 6, 20, 15, 3, 0.7, 1)] },
];
export const ENDLESS: LevelDef = { name: 'Endless Meadow', theme: 'meadow', w: 36, h: 26, need: 0, time: 0, stones: 8, bees: 1, flies: 0, foods: 7, exit: 'N', dark: [], obs: (r) => scatter(r, 'stump', 6, 36, 26, 0.6, [[18, 13, 6]]) };

// ------------------------------------------------------------------ state
export const STEP = 0.1, SPACING = 0.42;
const HEAD_R = 0.38;
export interface Game {
  kind: Kind; mode: 'adventure' | 'endless'; level: number; lv: LevelDef; obs: Ob[]; lives: number; score: number; time: number;
  x: number; y: number; a: number; trail: number[]; len: number; slow: number; safe: number; hold: number; dark: number[];
  foods: Food[]; stones: { x: number; y: number }[]; prizes: Prize[]; bugs: Bug[]; key: { x: number; y: number } | null; bird: Bird | null; hasKey: boolean; open: boolean;
  state: 'play' | 'dead' | 'clear' | 'over'; stateT: number; why: string; prizeT: number; t: number; events: string[]; msg: string; msgT: number; rand: () => number; best: number;
  /** when the snake last brushed along something */
  scraped?: number;
}
export function gate(lv: LevelDef): { x: number; y: number; a: number } {
  return lv.exit === 'N' ? { x: lv.w / 2, y: 0, a: -Math.PI / 2 } : lv.exit === 'S' ? { x: lv.w / 2, y: lv.h, a: Math.PI / 2 } : lv.exit === 'E' ? { x: lv.w, y: lv.h / 2, a: 0 } : { x: 0, y: lv.h / 2, a: Math.PI };
}
/** the snake starts on the far side from the gate, facing into the garden */
function startPos(lv: LevelDef) {
  return { x: lv.exit === 'E' ? 3 : lv.exit === 'W' ? lv.w - 3 : lv.w / 2, y: lv.exit === 'N' ? lv.h - 3 : lv.exit === 'S' ? 3 : lv.h / 2, a: gate(lv).a };
}
export function newGame(kind: Kind, mode: 'adventure' | 'endless', level = 0, seed = 1): Game {
  let s = (seed >>> 0) || 1;
  const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const g = { kind, mode, level, lives: 3, score: 0, rand, events: [], t: 0, best: 0 } as unknown as Game;
  loadLevel(g, level);
  return g;
}
export function loadLevel(g: Game, level: number) {
  const lv = g.mode === 'endless' ? ENDLESS : LEVELS[level];
  g.level = level; g.lv = lv; g.obs = lv.obs(g.rand); g.time = lv.time; g.dark = lv.dark.map(() => 0);
  g.foods = []; g.stones = []; g.prizes = []; g.bugs = []; g.key = null; g.bird = null; g.hasKey = false; g.open = false;
  g.len = SNAKES[g.kind].start; g.prizeT = 18; g.msg = g.mode === 'endless' ? 'Grow as long as you can!' : `${lv.name} — grow to ${lv.need}`; g.msgT = 3;
  spawn(g);
  for (let i = 0; i < lv.foods; i++) g.foods.push({ ...free(g), k: foodKind(g) });
  for (let i = 0; i < lv.stones; i++) g.stones.push(free(g));
  for (let i = 0; i < lv.bees; i++) g.bugs.push(bug(g, 'bee'));
  for (let i = 0; i < lv.flies; i++) g.bugs.push(bug(g, 'fly'));
}
function spawn(g: Game) {
  const p = startPos(g.lv);
  g.x = p.x; g.y = p.y; g.trail = [];
  // face the gate, or the nearest clear way into the garden
  const clear = (a: number) => [1, 2, 3, 4, 5].every((d) => !blocked(g, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 0.9));
  g.a = p.a;
  for (let k = 1; k <= 10 && !clear(g.a); k++) g.a = p.a + Math.ceil(k / 2) * 0.3 * (k % 2 ? 1 : -1);
  // lay the body out straight behind the head
  for (let d = 0; d <= (g.len + 2) * SPACING; d += STEP) g.trail.push(g.x - Math.cos(g.a) * d, g.y - Math.sin(g.a) * d);
  g.slow = 0; g.safe = 2; g.hold = 1; g.state = 'play'; g.stateT = 0;
}
const bug = (g: Game, k: 'bee' | 'fly'): Bug => ({ k, ...free(g, 4), a: g.rand() * 7, carry: null, carryT: 0, target: null, phase: g.rand() * 7 });
const foodKind = (g: Game): FoodK => { const r = g.rand(); return r < 0.5 ? 'apple' : r < 0.7 ? 'pear' : r < 0.85 ? 'plum' : 'mushroom'; };
export function blocked(g: Game, x: number, y: number, pad: number) {
  const lv = g.lv;
  if (x < pad || y < pad || x > lv.w - pad || y > lv.h - pad) return true;
  for (const o of g.obs) {
    if (o.k === 'hedge') { const dx = Math.max(Math.abs(x - o.x) - o.w! / 2, 0), dy = Math.max(Math.abs(y - o.y) - o.h! / 2, 0); if (Math.hypot(dx, dy) < pad) return true; }
    else if (Math.hypot(x - o.x, y - o.y) < o.r + pad) return true;
  }
  return false;
}
/** which way is out of whatever the head at (x, y) has run into: the fence, a hedge or a round obstacle */
export function wallNormal(g: Game, x: number, y: number, pad: number): [number, number] {
  const lv = g.lv;
  let best = Infinity, n: [number, number] = [0, 0];
  const take = (d: number, nx: number, ny: number) => { if (d < best) { best = d; n = [nx, ny]; } };
  take(x - pad, 1, 0); take(lv.w - pad - x, -1, 0); take(y - pad, 0, 1); take(lv.h - pad - y, 0, -1);
  for (const o of g.obs) {
    if (o.k === 'hedge') {
      const cx = Math.max(o.x - o.w! / 2, Math.min(o.x + o.w! / 2, x)), cy = Math.max(o.y - o.h! / 2, Math.min(o.y + o.h! / 2, y)), dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
      if (d > 1e-6) take(d - pad, dx / d, dy / d);
      else { const ex = o.w! / 2 - Math.abs(x - o.x), ey = o.h! / 2 - Math.abs(y - o.y); if (ex < ey) take(-ex - pad, Math.sign(x - o.x) || 1, 0); else take(-ey - pad, 0, Math.sign(y - o.y) || 1); }
    } else { const dx = x - o.x, dy = y - o.y, d = Math.hypot(dx, dy) || 1e-6; take(d - o.r - pad, dx / d, dy / d); }
  }
  return n;
}
/** a free spot away from walls, the snake, dark woods and other things */
function free(g: Game, pad = 1.2): { x: number; y: number } {
  for (let t = 0; t < 400; t++) {
    const x = pad + g.rand() * (g.lv.w - pad * 2), y = pad + g.rand() * (g.lv.h - pad * 2);
    if (blocked(g, x, y, 1)) continue;
    if (g.lv.dark.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r + 0.8)) continue;
    if (Math.hypot(x - g.x, y - g.y) < 3) continue;
    if ([...(g.foods || []), ...(g.stones || []), ...(g.prizes || [])].some((f) => Math.hypot(f.x - x, f.y - y) < 1.4)) continue;
    return { x, y };
  }
  return { x: g.lv.w / 2, y: g.lv.h / 2 };
}
export const segAt = (g: Game, i: number): [number, number] => {
  const k = Math.min(Math.round((i * SPACING) / STEP), g.trail.length / 2 - 1) * 2;
  return [g.trail[k], g.trail[k + 1]];
};
export const speedOf = (g: Game, boost = 0) => SNAKES[g.kind].speed * (1 + (g.mode === 'endless' ? Math.min(0.4, g.len / 200) : g.level * 0.02)) * (g.slow > 0 ? 0.55 : 1) * (boost > 0 ? 1.4 : boost < 0 ? 0.65 : 1);
const say = (g: Game, s: string, t = 2.2) => { g.msg = s; g.msgT = t; };
const pts = (g: Game, n: number) => { g.score += Math.round(n * SNAKES[g.kind].score); };

function crash(g: Game, why: string) {
  if (g.state !== 'play') return;
  g.state = 'dead'; g.stateT = 0; g.why = why; g.events.push('crash');
  say(g, why, 1.6);
}
/** advance the game: steer -1 left, 1 right; boost 1 faster, -1 slower */
export function step(g: Game, dt: number, steer: number, boost = 0) {
  g.t += dt; g.msgT -= dt;
  if (g.state === 'over') return;
  if (g.state === 'dead') {
    g.stateT += dt;
    if (g.stateT > 1.4) {
      g.lives--;
      if (g.lives <= 0) { g.state = 'over'; g.events.push('over'); say(g, 'Game over', 99); return; }
      if (g.why === 'Out of time!') g.time = g.lv.time;
      spawn(g); say(g, `${g.lives} ${g.lives === 1 ? 'life' : 'lives'} left`, 1.6);
    }
    return;
  }
  if (g.state === 'clear') { g.stateT += dt; return; }
  // a moment to get ready after (re)appearing; any steering starts at once
  if (g.hold > 0) { g.hold = steer || boost ? 0 : g.hold - dt; if (g.hold > 0) return; }
  const sn = SNAKES[g.kind];
  g.a += steer * sn.turn * dt;
  const v = speedOf(g, boost), nx = g.x + Math.cos(g.a) * v * dt, ny = g.y + Math.sin(g.a) * v * dt;
  g.slow = Math.max(0, g.slow - dt); g.safe = Math.max(0, g.safe - dt);
  // leaving through the open gate finishes the level
  const gt = gate(g.lv), atGate = Math.hypot(nx - gt.x, ny - gt.y) < 1.4;
  if (g.open && atGate) { g.state = 'clear'; g.stateT = 0; const bonus = Math.round(g.time) * 5 + g.len * 10; pts(g, bonus); g.events.push('clear'); say(g, `Level cleared! Bonus ${bonus}`, 3); return; }
  let mx = nx, my = ny;
  if (blocked(g, nx, ny, HEAD_R) && !(g.open && Math.hypot(nx - gt.x, ny - gt.y) < 2)) {
    // brushing past something at a shallow angle just turns you along it; only running straight into it hurts
    const [wx, wy] = wallNormal(g, nx, ny, HEAD_R), dx = Math.cos(g.a), dy = Math.sin(g.a), into = -(dx * wx + dy * wy);
    const ta = Math.atan2(dy + wy * into, dx + wx * into), sx = g.x + Math.cos(ta) * v * dt, sy = g.y + Math.sin(ta) * v * dt;
    if (into < 0.6 && !blocked(g, sx, sy, HEAD_R)) { g.a = ta; mx = sx; my = sy; if (g.t - (g.scraped ?? -9) > 0.5) { g.scraped = g.t; g.events.push('brush'); } }
    else {
      const what = g.obs.find((o) => (o.k === 'hedge' ? Math.max(Math.abs(nx - o.x) - o.w! / 2, Math.abs(ny - o.y) - o.h! / 2) < HEAD_R + 0.05 : Math.hypot(nx - o.x, ny - o.y) < o.r + HEAD_R + 0.05));
      crash(g, !what ? 'Ouch — the fence!' : what.k === 'hedge' ? 'Ouch — into the hedge!' : what.k === 'pond' ? 'Splash! Snakes and ponds don’t mix.' : 'Bonk! Watch where you slither.');
      return;
    }
  }
  g.x = mx; g.y = my;
  // the body follows the path the head took
  let lx = g.trail[0], ly = g.trail[1], d = Math.hypot(g.x - lx, g.y - ly);
  while (d >= STEP) { const f = STEP / d; lx += (g.x - lx) * f; ly += (g.y - ly) * f; g.trail.unshift(lx, ly); d -= STEP; }
  const keep = Math.ceil(((g.len + 2) * SPACING) / STEP) * 2;
  if (g.trail.length > keep) g.trail.length = keep;
  // biting your own tail cuts it off there
  for (let i = 6; i < g.len; i++) {
    const [sx, sy] = segAt(g, i);
    if (Math.hypot(g.x - sx, g.y - sy) < 0.5) { const lost = g.len - i; g.len = Math.max(3, i); g.events.push('bite'); say(g, `You bit your tail! −${lost}`); pts(g, -lost * 5); break; }
  }
  // the dark woods: linger and the thing inside bites
  g.lv.dark.forEach(([cx, cy, r], i) => {
    const inside = Math.hypot(g.x - cx, g.y - cy) < r;
    g.dark[i] = inside ? g.dark[i] + dt : Math.max(0, g.dark[i] - dt * 2);
    if (inside && g.dark[i] > 1.1 && g.safe <= 0) { g.dark[i] = 0; g.events.push('monster'); crash(g, 'Something in the dark woods bit you!'); }
  });
  if (g.state !== 'play') return;
  // food, stones, prizes, the key
  for (const f of g.foods.slice()) if (Math.hypot(g.x - f.x, g.y - f.y) < 0.7) {
    g.foods.splice(g.foods.indexOf(f), 1);
    const grow = f.k === 'mushroom' ? 2 : 1;
    g.len += grow; pts(g, (f.k === 'mushroom' ? 25 : 10) * (1 + g.level * 0.2)); g.events.push('eat');
    g.foods.push({ ...free(g), k: foodKind(g) });
  }
  for (const s of g.stones.slice()) if (Math.hypot(g.x - s.x, g.y - s.y) < 0.6) {
    g.stones.splice(g.stones.indexOf(s), 1);
    const lose = sn.tough ? 1 : 3; g.len = Math.max(3, g.len - lose); g.events.push('stone'); say(g, `Ugh, a stone! −${lose}`);
    g.stones.push(free(g));
  }
  for (const p of g.prizes.slice()) if (Math.hypot(g.x - p.x, g.y - p.y) < 0.8) {
    g.prizes.splice(g.prizes.indexOf(p), 1); g.events.push('prize');
    if (p.k === 'heart') { g.lives++; say(g, 'Extra life!'); }
    else if (p.k === 'star') { pts(g, 250 * (1 + g.level)); say(g, `Star bonus ${Math.round(250 * (1 + g.level) * sn.score)}`); }
    else if (g.mode === 'adventure') { g.time += 20; say(g, '+20 seconds'); }
    else { pts(g, 150); say(g, 'Time bonus 150'); }
  }
  if (g.key && Math.hypot(g.x - g.key.x, g.y - g.key.y) < 0.8) { g.key = null; g.hasKey = true; g.open = true; g.events.push('key'); say(g, 'You have the key — the gate is open!', 3); pts(g, 200); }
  // when the snake is long enough, a friend flies in with the key
  if (g.mode === 'adventure' && g.len >= g.lv.need && !g.key && !g.hasKey && !g.bird) {
    const at = free(g), from = { x: at.x < g.lv.w / 2 ? -4 : g.lv.w + 4, y: -4 };
    g.bird = { x: from.x, y: from.y, tx: at.x, ty: at.y, out: false, t: 0 }; g.events.push('bird'); say(g, 'Long enough! A friend is bringing the key…', 3);
  }
  if (g.bird) {
    const b = g.bird, dx = b.tx - b.x, dy = b.ty - b.y, dd = Math.hypot(dx, dy), sp = 7 * dt;
    b.t += dt;
    if (dd <= sp) { if (!b.out) { g.key = { x: b.tx, y: b.ty }; b.out = true; b.tx = b.x < g.lv.w / 2 ? g.lv.w + 6 : -6; b.ty = -6; g.events.push('drop'); } else g.bird = null; }
    else { b.x += (dx / dd) * sp; b.y += (dy / dd) * sp; }
  }
  // prizes come and go
  g.prizeT -= dt;
  if (g.prizeT <= 0) { g.prizeT = 22 + g.rand() * 12; const r = g.rand(); g.prizes.push({ ...free(g), k: r < 0.2 ? 'heart' : r < 0.6 ? 'star' : 'clock', t: 11 }); g.events.push('prizeUp'); }
  for (const p of g.prizes) p.t -= dt;
  g.prizes = g.prizes.filter((p) => p.t > 0);
  // insects
  for (const b of g.bugs) {
    b.phase += dt;
    if (b.k === 'bee') {
      if (b.carry) { b.carryT -= dt; if (b.carryT <= 0) { g.foods.push({ ...free(g), k: b.carry.k }); b.carry = null; g.events.push('dropFood'); } }
      else if (!b.target || !g.foods.includes(b.target)) { if (g.rand() < dt * 0.25 && g.foods.length) b.target = g.foods[Math.floor(g.rand() * g.foods.length)]; }
      if (b.target && !b.carry) {
        const da = Math.atan2(b.target.y - b.y, b.target.x - b.x) - b.a; b.a += Math.atan2(Math.sin(da), Math.cos(da)) * Math.min(1, dt * 3);
        if (Math.hypot(b.target.x - b.x, b.target.y - b.y) < 0.4) { g.foods.splice(g.foods.indexOf(b.target), 1); b.carry = b.target; b.carryT = 6; b.target = null; g.events.push('steal'); say(g, 'A bee stole your food!', 1.6); }
      } else b.a += Math.sin(b.phase * 1.3) * dt * 2;
    } else b.a += Math.sin(b.phase * 0.9) * dt * 2.4;
    const sp = b.k === 'bee' ? 2.4 : 4.6;
    b.x += Math.cos(b.a) * sp * dt; b.y += Math.sin(b.a) * sp * dt;
    if (b.x < 1 || b.x > g.lv.w - 1) { b.a = Math.PI - b.a; b.x = Math.max(1, Math.min(g.lv.w - 1, b.x)); }
    if (b.y < 1 || b.y > g.lv.h - 1) { b.a = -b.a; b.y = Math.max(1, Math.min(g.lv.h - 1, b.y)); }
    if (Math.hypot(g.x - b.x, g.y - b.y) < 0.7 && g.safe <= 0) {
      if (b.carry) { g.foods.push({ x: b.x, y: b.y, k: b.carry.k }); b.carry = null; }
      if (!sn.tough) { g.slow = 3; say(g, b.k === 'bee' ? 'Stung by a bee! Slowed down' : 'A dragonfly stung you! Slowed down', 1.6); }
      else pts(g, -10);
      g.safe = 1.2; g.events.push('sting');
    }
  }
  if (g.mode === 'endless' && g.bugs.length < 1 + Math.floor(g.len / 25)) g.bugs.push(bug(g, g.bugs.length % 2 ? 'fly' : 'bee'));
  if (g.mode === 'adventure') { g.time -= dt; if (g.time <= 0) { g.time = 0; crash(g, 'Out of time!'); } }
}
/** after a cleared level */
export function nextLevel(g: Game) {
  if (g.level + 1 >= LEVELS.length) { g.state = 'over'; g.events.push('win'); say(g, 'You found your way out of every garden!', 99); return false; }
  loadLevel(g, g.level + 1);
  return true;
}
