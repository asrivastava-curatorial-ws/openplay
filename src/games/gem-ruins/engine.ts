/** Gem Ruins rules. The map has two layers: a floor (plain, ice, water, bridge, pressure plate,
 *  checkpoint, spike trap, fire vent) and the things on it (walls, earth, rocks, gems, keys, doors,
 *  chests…). Every tick the explorer moves (or waits), then rocks and gems fall and roll, icicles drop,
 *  and the creatures move. step() never changes its input, so the solver can search states. */

export type WorldId = 'angkor' | 'bavaria' | 'siberia';
export interface Level { name: string; world: WorldId; need: number; rows: string[]; hint?: string }
export type MonK = 'snake' | 'spider' | 'knight';
export interface Mon { k: MonK; x: number; y: number; d: number }
export type Dir = 'L' | 'R' | 'U' | 'D' | '.';
export interface St {
  w: number; h: number; obj: string[]; floor: string[]; fall: Uint8Array; px: number; py: number; face: number; slide: Dir | '';
  gems: number; reds: number; keys: number; mallet: boolean; lives: number; need: number; mons: Mon[]; tick: number;
  dead: string; won: boolean; moves: number;
  /** what happened this tick, for drawing and sound: [from, to, thing] moves, and events */
  anim: [number, number, string][]; ev: string[];
}

/** Map characters.
 *  Things: # wall · % cracked wall (needs the mallet) · . earth · O rock · * gem · $ red gem · K key · D door
 *          E exit · C chest (red gem) · H chest (extra life) · M mallet · | gate · I icicle · ^ spikes
 *  Floors: = ice · ~ water · _ pressure plate · S checkpoint · t spike trap · F fire vent
 *  Start and creatures: P explorer · B snake (left–right) · Y spider (up–down) · X knight (patrols, charges) */
const FLOORS = new Set(['=', '~', '_', 'S', 't', 'F']);
export function load(l: Level, lives = 3): St {
  const h = l.rows.length, w = Math.max(...l.rows.map((r) => r.length));
  const obj: string[] = [], floor: string[] = [], mons: Mon[] = [];
  let px = 1, py = 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = l.rows[y][x] ?? '#';
    let o = ch, f = ' ';
    if (FLOORS.has(ch)) { f = ch; o = ' '; }
    if (ch === 'P') { px = x; py = y; o = ' '; }
    if (ch === 'B' || ch === 'Y' || ch === 'X') { mons.push({ k: ch === 'B' ? 'snake' : ch === 'Y' ? 'spider' : 'knight', x, y, d: 1 }); o = ' '; }
    obj.push(o); floor.push(f);
  }
  return { w, h, obj, floor, fall: new Uint8Array(w * h), px, py, face: 1, slide: '', gems: 0, reds: 0, keys: 0, mallet: false, lives, need: l.need, mons, tick: 0, dead: '', won: false, moves: 0, anim: [], ev: [] };
}

export const ROUND = (c: string) => c === 'O' || c === '*' || c === '$';
const SOLID_FOR_MON = (c: string) => c !== ' ';
/** is a spike trap up / fire vent burning on this tick? */
export const trapUp = (s: St, i: number) => (s.tick + i) % 6 < 3;
export const fireOn = (s: St, i: number) => (s.tick + i * 3) % 8 < 4;
export const gatesOpen = (s: St) => { for (let i = 0; i < s.floor.length; i++) if (s.floor[i] === '_' && (s.obj[i] !== ' ' || (s.px + s.py * s.w === i))) return true; return false; };

export function step(s0: St, d: Dir): St {
  if (s0.dead || s0.won) return s0;
  const s: St = { ...s0, obj: s0.obj.slice(), floor: s0.floor.slice(), fall: s0.fall.slice(), mons: s0.mons.map((m) => ({ ...m })), tick: s0.tick + 1, moves: s0.moves + 1, anim: [], ev: [] };
  const W = s.w, H = s.h, inb = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H;
  const o = (x: number, y: number) => (inb(x, y) ? s.obj[y * W + x] : '#'), fl = (x: number, y: number) => (inb(x, y) ? s.floor[y * W + x] : ' ');
  const monAt = (x: number, y: number) => s.mons.findIndex((m) => m.x === x && m.y === y);
  const kill = (why: string) => { if (!s.dead) { s.dead = why; s.ev.push('die'); } };
  // ---- 1. the explorer
  let dir: Dir = s.slide || d;
  if (dir !== '.') {
    const dx = dir === 'L' ? -1 : dir === 'R' ? 1 : 0, dy = dir === 'U' ? -1 : dir === 'D' ? 1 : 0;
    if (dx) s.face = dx;
    const nx = s.px + dx, ny = s.py + dy, i = ny * W + nx, t = o(nx, ny), f = fl(nx, ny);
    let go = false;
    if (!inb(nx, ny) || f === '~') go = false;
    else if (t === ' ' || t === '.') { go = true; if (t === '.') s.ev.push('dig'); }
    else if (t === '*') { s.gems++; go = true; s.ev.push('gem'); }
    else if (t === '$') { s.reds++; go = true; s.ev.push('red'); }
    else if (t === 'K') { s.keys++; go = true; s.ev.push('key'); }
    else if (t === 'M') { s.mallet = true; go = true; s.ev.push('key'); }
    else if (t === 'C') { s.reds++; s.obj[i] = ' '; s.ev.push('chest'); }
    else if (t === 'H') { s.lives++; s.obj[i] = ' '; s.ev.push('life'); }
    else if (t === 'D' && s.keys > 0) { s.keys--; s.obj[i] = ' '; go = true; s.ev.push('door'); }
    else if (t === '%' && s.mallet) { s.obj[i] = ' '; s.ev.push('smash'); }
    else if (t === '|' && gatesOpen(s)) go = true;
    else if (t === 'E') { if (s.gems >= s.need) { go = true; s.won = true; s.ev.push('win'); } }
    else if (t === '^') { go = true; kill('Spikes!'); }
    else if (t === 'O' && dy === 0 && !s.fall[i]) {
      const bx = nx + dx, bi = ny * W + bx;
      if (inb(bx, ny) && o(bx, ny) === ' ' && monAt(bx, ny) < 0 && !(bx === s.px && ny === s.py)) {
        s.obj[i] = ' ';
        if (fl(bx, ny) === '~') { s.floor[bi] = 'b'; s.ev.push('splash'); } else s.obj[bi] = 'O';
        s.anim.push([i, bi, 'O']); go = true; s.ev.push('push');
      }
    }
    if (go) {
      if (t !== 'E' && t !== '|') s.obj[i] = ' ';
      s.px = nx; s.py = ny;
      if (monAt(nx, ny) >= 0) kill('Bitten!');
      if (f === 't' && trapUp(s, i)) kill('Spikes!');
      if (f === 'F' && fireOn(s, i)) kill('Burnt!');
      if (f === 'S') s.ev.push('checkpoint');
      // ice keeps you sliding until something stops you
      s.slide = f === '=' ? dir : '';
    } else s.slide = '';
    if (s.won || s.dead) return s;
  }
  // ---- 2. rocks and gems fall, and roll off other round things
  const moved = new Uint8Array(W * H), fall = new Uint8Array(W * H);
  for (let y = H - 2; y >= 0; y--) for (let x = 0; x < W; x++) {
    const i = y * W + x, ch = s.obj[i];
    if (moved[i]) continue;
    if (ch === 'I') {
      // icicles drop when you walk underneath, and shatter where they land
      const falling = s.fall[i];
      if (!falling) {
        if (s.px === x && s.py > y && s.py - y <= 8) { let clear = true; for (let yy = y + 1; yy < s.py; yy++) if (o(x, yy) !== ' ') clear = false; if (clear) { fall[i] = 1; s.ev.push('crack'); } }
        continue;
      }
      const bi = i + W;
      if (s.px === x && s.py === y + 1) { s.obj[i] = ' '; kill('Icicle!'); continue; }
      const m = monAt(x, y + 1);
      if (m >= 0) { s.mons.splice(m, 1); s.obj[i] = ' '; s.obj[bi] = '*'; s.ev.push('squash'); continue; }
      if (o(x, y + 1) === ' ' && fl(x, y + 1) !== '~') { s.obj[i] = ' '; s.obj[bi] = 'I'; fall[bi] = 1; moved[bi] = 1; s.anim.push([i, bi, 'I']); continue; }
      s.obj[i] = ' '; s.ev.push('shatter'); s.anim.push([i, i, 'x']);
      continue;
    }
    if (!ROUND(ch)) continue;
    const bi = i + W, below = o(x, y + 1), onYou = s.px === x && s.py === y + 1, m = monAt(x, y + 1);
    if (onYou) { if (s.fall[i]) kill('Crushed!'); continue; }
    if (m >= 0) { if (s.fall[i]) { s.mons.splice(m, 1); s.obj[bi] = '*'; s.ev.push('squash'); } continue; }
    if (below === ' ') {
      s.obj[i] = ' ';
      if (fl(x, y + 1) === '~') { s.floor[bi] = 'b'; s.ev.push('splash'); s.anim.push([i, bi, ch]); }
      else { s.obj[bi] = ch; fall[bi] = 1; moved[bi] = 1; s.anim.push([i, bi, ch]); }
      continue;
    }
    if (ROUND(below) && !s.fall[bi]) {
      for (const sx of [-1, 1]) {
        const free = (xx: number, yy: number) => o(xx, yy) === ' ' && fl(xx, yy) !== '~' && !(s.px === xx && s.py === yy) && monAt(xx, yy) < 0;
        if (free(x + sx, y) && free(x + sx, y + 1)) { s.obj[i] = ' '; s.obj[i + sx] = ch; fall[i + sx] = 1; moved[i + sx] = 1; s.anim.push([i, i + sx, ch]); break; }
      }
    }
    if (s.fall[i] && !fall[i] && s.obj[i] === ch) s.ev.push('thud');
  }
  s.fall = fall;
  // ---- 3. creatures
  for (const m of s.mons) {
    if (m.k === 'knight' && s.tick % 2) continue; // knights are heavy
    if (m.k === 'knight' && m.y === s.py && Math.abs(m.x - s.px) <= 6) {
      const sx = Math.sign(s.px - m.x); let clear = true;
      for (let x = m.x + sx; x !== s.px; x += sx) if (SOLID_FOR_MON(o(x, m.y))) clear = false;
      if (clear) m.d = sx;
    }
    const [dx, dy] = m.k === 'spider' ? [0, m.d] : [m.d, 0];
    const free = (x: number, y: number) => inb(x, y) && !SOLID_FOR_MON(o(x, y)) && fl(x, y) !== '~' && monAt(x, y) < 0;
    const from = m.y * W + m.x;
    if (free(m.x + dx, m.y + dy)) { m.x += dx; m.y += dy; }
    else { m.d = -m.d; const [ex, ey] = m.k === 'spider' ? [0, m.d] : [m.d, 0]; if (free(m.x + ex, m.y + ey)) { m.x += ex; m.y += ey; } }
    s.anim.push([from, m.y * W + m.x, m.k]);
    if (m.x === s.px && m.y === s.py) kill(m.k === 'snake' ? 'Bitten!' : m.k === 'spider' ? 'Spider bite!' : 'The knight got you!');
  }
  // ---- 4. traps under you
  const pi = s.py * W + s.px;
  if (s.floor[pi] === 't' && trapUp(s, pi)) kill('Spikes!');
  if (s.floor[pi] === 'F' && fireOn(s, pi)) kill('Burnt!');
  return s;
}

/** state identity for the solver */
export const key = (s: St) => `${s.px},${s.py},${s.gems},${s.keys},${s.mallet ? 1 : 0},${s.slide},${s.tick % 24}|${s.obj.join('')}|${s.floor.join('')}|${s.fall.join('')}|${s.mons.map((m) => `${m.x},${m.y},${m.d}`).join(';')}`;

/** best-first search for a way through (tests and hints): heads for the nearest gem while more are
 *  needed, then for the exit */
export function solve(start: St, limit = 400000): Dir[] | null {
  const W = start.w;
  const exits: number[] = [];
  start.obj.forEach((c, i) => { if (c === 'E') exits.push(i); });
  const h = (s: St) => {
    let best = Infinity;
    if (s.gems < s.need) { for (let i = 0; i < s.obj.length; i++) if (s.obj[i] === '*') best = Math.min(best, Math.abs((i % W) - s.px) + Math.abs(Math.floor(i / W) - s.py)); }
    else for (const e of exits) best = Math.min(best, Math.abs((e % W) - s.px) + Math.abs(Math.floor(e / W) - s.py));
    return (s.need - Math.min(s.need, s.gems)) * 30 + (best === Infinity ? 60 : best) + (s.keys + (s.mallet ? 1 : 0)) * -3;
  };
  const seen = new Map<string, [string, Dir] | null>([[key(start), null]]);
  const heap: [number, St][] = [];
  const push = (e: [number, St]) => { heap.push(e); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; } heap[i] = e; };
  const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= last[0]) break; heap[i] = heap[c]; i = c; } heap[i] = last; } return top; };
  push([h(start), start]);
  while (heap.length && seen.size < limit) {
    const [, s] = pop(), ks = key(s);
    for (const d of (s.slide ? ['.'] : ['L', 'R', 'U', 'D', '.']) as Dir[]) {
      const n = step(s, d);
      if (n.dead) continue;
      const kn = key(n);
      if (seen.has(kn)) continue;
      seen.set(kn, [ks, d]);
      if (n.won) {
        const path: Dir[] = [];
        for (let c: string = kn; seen.get(c); c = seen.get(c)![0]) path.unshift(seen.get(c)![1]);
        return path;
      }
      push([n.moves * 0.3 + h(n), n]);
    }
  }
  return null;
}

/** Faster planner for big maps: search to the next gem (then the exit), commit, and repeat. If a leg
 *  fails it backs up one gem and bans that gem for the leg. Falls back to nothing (null) if stuck. */
export function plan(start: St, legLimit = 60000, avoid: number[] = []): Dir[] | null {
  const W = start.w;
  const exits: number[] = [];
  start.obj.forEach((c, i) => { if (c === 'E') exits.push(i); });
  const leg = (s0: St, banned: Set<number>): Dir[] | null => {
    const want = s0.gems < s0.need;
    const h = (s: St) => {
      let best = Infinity;
      if (want) { for (let i = 0; i < s.obj.length; i++) if (s.obj[i] === '*' && !banned.has(i)) best = Math.min(best, Math.abs((i % W) - s.px) + Math.abs(Math.floor(i / W) - s.py)); }
      else for (const e of exits) best = Math.min(best, Math.abs((e % W) - s.px) + Math.abs(Math.floor(e / W) - s.py));
      return (best === Infinity ? 80 : best) - s.keys * 4 - (s.mallet ? 4 : 0);
    };
    const seen = new Map<string, [string, Dir] | null>([[key(s0), null]]);
    const heap: [number, St][] = [];
    const push = (e: [number, St]) => { heap.push(e); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; } heap[i] = e; };
    const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= last[0]) break; heap[i] = heap[c]; i = c; } heap[i] = last; } return top; };
    push([h(s0), s0]);
    while (heap.length && seen.size < legLimit) {
      const [, s] = pop(), ks = key(s);
      for (const d of (s.slide ? ['.'] : ['L', 'R', 'U', 'D', '.']) as Dir[]) {
        const n = step(s, d);
        if (n.dead || avoid.some((i) => s.obj[i] !== n.obj[i])) continue;
        const kn = key(n);
        if (seen.has(kn)) continue;
        seen.set(kn, [ks, d]);
        const pi = n.py * W + n.px;
        if (n.won || (want && n.gems > s0.gems && !banned.has(pi))) {
          const path: Dir[] = [];
          for (let c: string = kn; seen.get(c); c = seen.get(c)![0]) path.unshift(seen.get(c)![1]);
          return path;
        }
        push([(n.moves - s0.moves) * 0.5 + h(n), n]);
      }
    }
    return null;
  };
  // commit to each leg in turn (good levels never need much backtracking)
  let s = start, path: Dir[] = [];
  for (let legs = 0; legs < 200 && !s.won; legs++) {
    const p = leg(s, new Set());
    if (!p) { failedAt = s.gems; return null; }
    for (const d of p) s = step(s, d);
    path = path.concat(p);
  }
  return s.won ? path : null;
}
/** for the level tests: how many gems the planner had when it got stuck */
export let failedAt = -1;
