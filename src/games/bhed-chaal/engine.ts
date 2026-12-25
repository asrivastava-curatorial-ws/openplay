/** Bhed Chaal — sheep follow each other, wherever that leads. Give some of them a job and bring the herd
 *  home. The land is a picture made of single dots that can be dug, blown up and built upon. */

export const TICK = 30, FATAL = 70;
export type Job = 'climb' | 'float' | 'stop' | 'build' | 'bash' | 'mine' | 'dig' | 'puff';
export const JOBS: Job[] = ['climb', 'float', 'stop', 'build', 'bash', 'mine', 'dig', 'puff'];
export const JOB: Record<Job, { name: string; text: string }> = {
  climb: { name: 'Climber', text: 'goes up walls, for good' }, float: { name: 'Umbrella', text: 'lands softly from any height, for good' }, stop: { name: 'Constable', text: 'stands still and turns the others round' }, build: { name: 'Mason', text: 'lays twelve steps upwards' },
  bash: { name: 'Tunneller', text: 'digs straight ahead' }, mine: { name: 'Miner', text: 'digs down at a slant' }, dig: { name: 'Well-digger', text: 'digs straight down' }, puff: { name: 'Puffer', text: 'swells up and bursts a hole; loses only the wool' },
};
/** 0 air, 1 earth, 2 stone, 3 steps laid by a mason */
export interface Level { name: string; hint: string; w: number; h: number; theme: number; land: string; in: [number, number][]; out: [number, number]; n: number; need: number; secs: number; every: number; jobs: Partial<Record<Job, number>>; plan: string }
export type Do = 'walk' | 'fall' | 'climb' | 'top' | 'stop' | 'build' | 'shrug' | 'bash' | 'mine' | 'dig' | 'home' | 'splat' | 'sink' | 'prick' | 'gone' | 'saved';
export interface Sheep { id: number; x: number; y: number; d: 1 | -1; do: Do; t: number; fell: number; up: boolean; brolly: boolean; fuse: number; shorn: boolean; n: number; px: number; py: number }
export interface Zone { k: 'water' | 'thorn'; x: number; y: number; w: number; h: number }
export interface Game { lv: Level; w: number; h: number; m: Uint8Array; zones: Zone[]; sheep: Sheep[]; t: number; out: number; saved: number; lost: number; left: Partial<Record<Job, number>>; every: number; next: number; giveUp: boolean; done: boolean; ev: { k: string; x: number; y: number; r?: number }[]; dirty: [number, number, number, number][]; used: number; idle: number }

/** The land is written in short orders: R x y w h earth, S the same in stone, X the same cut away, C x y r a
 *  ball of earth, K x y r a round hole, P x y x y … earth with those corners, Q the same cut away,
 *  W x y w h water, T x y w thorns. */
export function paint(lv: Level): { m: Uint8Array; zones: Zone[] } {
  const { w, h } = lv, m = new Uint8Array(w * h), zones: Zone[] = [];
  const poly = (p: number[], v: number) => { const ys = p.filter((_, i) => i % 2); for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(h - 1, Math.max(...ys)); y++) { const xs: number[] = []; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length, [x1, y1, x2, y2] = [p[i], p[i + 1], p[j], p[j + 1]]; if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1)); } xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.max(0, Math.ceil(xs[i])); x <= Math.min(w - 1, xs[i + 1]); x++) if (v || m[y * w + x] !== 2) m[y * w + x] = v; } };
  const ball = (cx: number, cy: number, r: number, v: number) => { for (let y = Math.max(0, cy - r); y <= Math.min(h - 1, cy + r); y++) for (let x = Math.max(0, cx - r); x <= Math.min(w - 1, cx + r); x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r && (v || m[y * w + x] !== 2)) m[y * w + x] = v; };
  for (const op of lv.land.trim().split(/\s*;\s*/)) {
    if (!op) continue; const [k, ...a] = op.trim().split(/\s+/), n = a.map(Number); if (n.some((v) => !Number.isFinite(v))) throw new Error(`${lv.name}: cannot read "${op}"`);
    if (k === 'R' || k === 'S' || k === 'X') for (let y = Math.max(0, n[1]); y < Math.min(h, n[1] + n[3]); y++) for (let x = Math.max(0, n[0]); x < Math.min(w, n[0] + n[2]); x++) m[y * w + x] = k === 'R' ? 1 : k === 'S' ? 2 : 0;
    else if (k === 'C' || k === 'K') ball(n[0], n[1], n[2], k === 'C' ? 1 : 0); else if (k === 'P' || k === 'Q') poly(n, k === 'P' ? 1 : 0);
    else if (k === 'W') zones.push({ k: 'water', x: n[0], y: n[1], w: n[2], h: n[3] }); else if (k === 'T') zones.push({ k: 'thorn', x: n[0], y: n[1] - 7, w: n[2], h: 9 }); else throw new Error(`${lv.name}: unknown order "${op}"`);
  }
  return { m, zones };
}
export function newGame(lv: Level): Game { const { m, zones } = paint(lv); return { lv, w: lv.w, h: lv.h, m, zones, sheep: [], t: 0, out: 0, saved: 0, lost: 0, left: { ...lv.jobs }, every: lv.every, next: 45, giveUp: false, done: false, ev: [], dirty: [], used: 0, idle: 0 }; }
const at = (g: Game, x: number, y: number) => (x < 0 || x >= g.w ? 2 : y < 0 ? 0 : y >= g.h ? 0 : g.m[y * g.w + x]);
const hard = (g: Game, x: number, y: number) => at(g, x, y) > 0;
function clear(g: Game, x0: number, y0: number, x1: number, y1: number, inside?: (x: number, y: number) => boolean): [number, number] {
  let cut = 0, rock = 0; for (let y = Math.max(0, y0); y <= Math.min(g.h - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(g.w - 1, x1); x++) { if (inside && !inside(x, y)) continue; const i = y * g.w + x, v = g.m[i]; if (v === 2) rock++; else if (v) { g.m[i] = 0; cut++; } } if (cut) g.dirty.push([x0, y0, x1, y1]); return [cut, rock];
}
export const walking = (s: Sheep) => ['walk', 'shrug', 'build', 'bash', 'mine', 'dig'].includes(s.do);
/** may this sheep take this job now? */
export function can(g: Game, s: Sheep, j: Job): boolean {
  if (!g.left[j] || s.fuse || ['home', 'splat', 'sink', 'prick', 'gone', 'saved', 'top'].includes(s.do)) return false;
  if (j === 'climb') return !s.up; if (j === 'float') return !s.brolly; if (j === 'puff') return !s.shorn; if (s.do === 'stop') return false; if (!walking(s) || s.do === j) return false;
  return j !== 'build' || s.y > 12;
}
export function give(g: Game, s: Sheep, j: Job): boolean {
  if (!can(g, s, j)) return false; g.left[j]!--; g.used++; g.ev.push({ k: 'job', x: s.x, y: s.y });
  if (j === 'climb') s.up = true; else if (j === 'float') s.brolly = true; else if (j === 'puff') s.fuse = 90; else { s.do = j; s.t = 0; s.n = 0; } return true;
}
const start = (s: Sheep, d: Do) => { s.do = d; s.t = 0; s.n = 0; };
const lose = (g: Game, s: Sheep, d: Do, k: string) => { start(s, d); g.lost++; g.ev.push({ k, x: s.x, y: s.y }); };

function one(g: Game, s: Sheep) {
  s.px = s.x; s.py = s.y; s.t++;
  if (s.do === 'gone' || s.do === 'saved') return;
  if (s.do === 'splat' || s.do === 'sink' || s.do === 'prick') { if (s.t > 40) s.do = 'gone'; if (s.do === 'sink' && s.t % 4 === 0) s.y++; return; }
  if (s.do === 'home') { if (s.t > 14) s.do = 'saved'; return; }
  if (s.fuse && --s.fuse === 0) { const cy = s.y - 6; clear(g, s.x - 17, cy - 17, s.x + 17, cy + 17, (x, y) => (x - s.x) ** 2 + (y - cy) ** 2 <= 17 * 17); s.shorn = true; g.ev.push({ k: 'bang', x: s.x, y: cy, r: 17 }); start(s, 'fall'); s.fell = 0; return; }
  for (const z of g.zones) if (s.x >= z.x && s.x < z.x + z.w && s.y > z.y + (z.k === 'water' ? 3 : 1) && s.y <= z.y + z.h + 4) { lose(g, s, z.k === 'water' ? 'sink' : 'prick', z.k); return; }
  if (s.y >= g.h + 12) { s.do = 'gone'; g.lost++; g.ev.push({ k: 'far', x: s.x, y: g.h }); return; }
  const [ox, oy] = g.lv.out; if (Math.abs(s.x - ox) < 4 && Math.abs(s.y - oy) < 9 && s.do !== 'stop' && s.do !== 'fall') { start(s, 'home'); g.saved++; g.ev.push({ k: 'home', x: s.x, y: s.y }); return; }
  const ground = hard(g, s.x, s.y), fall = () => { start(s, 'fall'); s.fell = 0; };
  switch (s.do) {
    case 'fall': { const v = s.brolly && s.fell > 12 ? 1 : s.fell < 6 ? 2 : 3; for (let i = 0; i < v; i++) { if (hard(g, s.x, s.y)) break; s.y++; s.fell++; } if (hard(g, s.x, s.y)) { let k = 0; while (k < 4 && hard(g, s.x, s.y - 1)) { s.y--; k++; } if (s.fell > FATAL && !s.brolly) lose(g, s, 'splat', 'splat'); else { if (s.fell > 8) g.ev.push({ k: 'land', x: s.x, y: s.y }); start(s, 'walk'); } } return; }
    case 'climb': { const x = s.x + s.d; if (!hard(g, x, s.y - 9)) { start(s, 'top'); return; } if (hard(g, s.x, s.y - 11) || s.y < 14) { s.d = -s.d as 1 | -1; s.x += s.d; fall(); return; } if (s.t % 2 === 0) s.y--; return; }
    case 'top': { if (s.t <= 9) { s.y--; return; } s.x += s.d; let k = 0; while (k < 8 && hard(g, s.x, s.y - 1)) { s.y--; k++; } start(s, 'walk'); return; }
    case 'stop': if (!ground) fall(); return;
    case 'shrug': if (!ground) fall(); else if (s.t > 18) start(s, 'walk'); return;
    case 'build': {
      if (!ground) { fall(); return; } if (s.t < 13) return; s.t = 0; const a = Math.min(s.x, s.x + s.d * 6), b = Math.max(s.x, s.x + s.d * 6);
      for (let y = s.y - 2; y < s.y; y++) for (let x = Math.max(0, a); x <= Math.min(g.w - 1, b); x++) if (!g.m[y * g.w + x]) g.m[y * g.w + x] = 3; g.dirty.push([a, s.y - 2, b, s.y]); g.ev.push({ k: 'brick', x: s.x, y: s.y, r: s.n });
      s.y -= 2; let hit = false; for (let i = 1; i <= 4 && !hit; i++) { const x = s.x + s.d; if (hard(g, x, s.y - 1) || hard(g, x, s.y - 9)) hit = true; else s.x = x; } if (hit) { let k = 0; while (k <= 7 && hard(g, s.x + s.d, s.y - 1 - k)) k++; if (k > 6 || hard(g, s.x + s.d, s.y - k - 8)) s.d = -s.d as 1 | -1; start(s, 'walk'); return; }
      if (++s.n >= 12) start(s, 'shrug'); return;
    }
    case 'bash': {
      if (!ground) { fall(); return; } if (s.t % 3) return; const d = s.d, a = Math.min(s.x, s.x + d * 8), b = Math.max(s.x, s.x + d * 8), [cut, rock] = clear(g, a, s.y - 10, b, s.y - 1); if (rock > 14) { s.d = -d as 1 | -1; start(s, 'walk'); g.ev.push({ k: 'clink', x: s.x, y: s.y }); return; }
      if (cut) { s.n = 0; if (s.t % 9 === 0) g.ev.push({ k: 'dig', x: s.x + d * 8, y: s.y - 5 }); } else if (++s.n > 7) { start(s, 'walk'); return; } s.x += d; if (s.x < 3 || s.x > g.w - 4) { s.d = -d as 1 | -1; start(s, 'walk'); } return;
    }
    case 'mine': {
      if (s.t % 5) return; const d = s.d, cx = s.x + d * 4, cy = s.y - 4, [cut, rock] = clear(g, cx - 8, cy - 8, cx + 8, cy + 8, (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= 62 && y < s.y + 2); if (rock > 14) { s.d = -d as 1 | -1; start(s, 'walk'); g.ev.push({ k: 'clink', x: s.x, y: s.y }); return; }
      if (cut && s.t % 10 === 0) g.ev.push({ k: 'dig', x: cx, y: cy }); if (!cut && ++s.n > 5) { start(s, 'walk'); return; } if (cut) s.n = 0; s.x += d * 2; s.y += 2; if (!hard(g, s.x, s.y) && !hard(g, s.x, s.y + 1) && !hard(g, s.x, s.y + 2)) fall(); return;
    }
    case 'dig': { if (s.t % 3) return; const [cut, rock] = clear(g, s.x - 5, s.y - 3, s.x + 5, s.y); if (rock > 3) { start(s, 'walk'); g.ev.push({ k: 'clink', x: s.x, y: s.y }); return; } if (cut && s.t % 9 === 0) g.ev.push({ k: 'dig', x: s.x, y: s.y }); s.y++; if (!hard(g, s.x, s.y) && !hard(g, s.x, s.y + 1) && !hard(g, s.x - 3, s.y + 1) && !hard(g, s.x + 3, s.y + 1)) fall(); return; }
    case 'walk': {
      if (!ground) { fall(); return; }
      // a constable turns everybody round
      for (const o of g.sheep) if (o.do === 'stop' && Math.abs(o.y - s.y) < 10 && (o.x - s.x) * s.d > 0 && Math.abs(o.x - s.x) < 9) { s.d = -s.d as 1 | -1; return; }
      // and nobody pushes past a sheep at work
      for (const o of g.sheep) if (o !== s && (o.do === 'build' || o.do === 'shrug' || o.do === 'bash' || o.do === 'mine') && o.d === s.d && (o.x - s.x) * s.d >= 0 && Math.abs(o.x - s.x) < 9 && Math.abs(o.y - s.y) < 9 && (o.x !== s.x || o.id < s.id)) return;
      const x = s.x + s.d; let k = 0; while (k <= 6 && hard(g, x, s.y - 1 - k)) k++;
      if (k > 6) { if (s.up) { start(s, 'climb'); return; } s.d = -s.d as 1 | -1; return; }
      s.x = x; if (k) { s.y -= k; return; } k = 0; while (k < 5 && !hard(g, x, s.y + k)) k++; if (k < 5) { s.y += k; return; }
      // a crack narrower than a sheep is no hole
      for (let j = 1; j <= 5; j++) for (let q = -2; q < 5; q++) if (hard(g, x + s.d * j, s.y + q) && !hard(g, x + s.d * j, s.y + q - 1)) { s.x = x + s.d * j; s.y += q; return; }
      fall(); return;
    }
  }
}
/** one step of 1/30 second */
export function step(g: Game) {
  if (g.done) return; g.t++;
  if (g.out < g.lv.n && !g.giveUp && --g.next <= 0) { g.next = g.every; const [x, y] = g.lv.in[g.out % g.lv.in.length]; g.sheep.push({ id: g.out++, x, y, px: x, py: y, d: 1, do: 'fall', t: 0, fell: 0, up: false, brolly: false, fuse: 0, shorn: false, n: 0 }); g.ev.push({ k: 'baa', x, y }); }
  for (const s of g.sheep) one(g, s);
  const all = g.out >= g.lv.n || g.giveUp, over = all && g.sheep.every((s) => s.do === 'gone' || s.do === 'saved'); g.idle = all && g.sheep.every((s) => s.do === 'gone' || s.do === 'saved' || s.do === 'stop') ? g.idle + 1 : 0; if (over || g.idle > 75 || g.t > g.lv.secs * TICK) g.done = true;
}
export function surrender(g: Game) { g.giveUp = true; for (const s of g.sheep) if (!['gone', 'saved', 'home'].includes(s.do)) { s.do = 'gone'; g.lost++; g.ev.push({ k: 'puffoff', x: s.x, y: s.y }); } g.done = true; }

/** Plays the plan that comes with a level. "build:300>" makes the first walker that passes x = 300 to the
 *  right a mason; "<" is for leftwards, "#2" skips two sheep first, "@120-200" only heights in between,
 *  "+40" waits forty steps more. One order may wait for another: orders after a comma go in turn,
 *  and "*5" repeats an order for five different sheep. */
interface Order { job: Job; x: number; d: 1 | -1 | 0; skip: number; y0: number; y1: number; wait: number; seen: Set<number> }
export class Plan {
  private lines: Order[][]; private held: { o: Order; s: Sheep; at: number }[] = [];
  constructor(plan: string) { this.lines = plan.trim().split(/\s*;\s*/).filter(Boolean).map((l) => l.split(/\s*,\s*/).flatMap((q) => { const r = /\*(\d+)$/.exec(q); return r ? Array(+r[1]).fill(q.slice(0, r.index)) : [q]; }).map((q: string) => { const m = /^(\w+):(\d+)([<>|])(?:#(\d+))?(?:@(\d+)-(\d+))?(?:\+(\d+))?$/.exec(q); if (!m || !JOBS.includes(m[1] as Job)) throw new Error(`cannot read the plan "${q}"`); return { job: m[1] as Job, x: +m[2], d: m[3] === '>' ? 1 : m[3] === '<' ? -1 : 0, skip: +(m[4] ?? 0), y0: +(m[5] ?? -99), y1: +(m[6] ?? 9999), wait: +(m[7] ?? 0), seen: new Set<number>() }; })); }
  get over() { return this.lines.every((l) => !l.length) && !this.held.length; }
  get rest() { return this.lines.map((l) => l.map((o) => `${o.job}:${o.x}`).join(',')).filter(Boolean).join(' ; '); }
  step(g: Game) {
    this.held = this.held.filter((h) => { if (g.t < h.at) return true; give(g, h.s, h.o.job); return false; });
    for (const l of this.lines) { const o = l[0]; if (!o) continue; for (const s of g.sheep) if (can(g, s, o.job) && s.do !== 'fall' && s.y >= o.y0 && s.y <= o.y1 && (!o.d || s.d === o.d) && (o.d > 0 ? s.x >= o.x && s.x < o.x + 14 : o.d < 0 ? s.x <= o.x && s.x > o.x - 14 : Math.abs(s.x - o.x) < 5) && !o.seen.has(s.id)) { if (o.seen.size < o.skip) { o.seen.add(s.id); continue; } l.shift(); if (o.wait) this.held.push({ o, s, at: g.t + o.wait }); else give(g, s, o.job); break; } }
  }
}
