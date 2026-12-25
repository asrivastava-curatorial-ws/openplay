/** Jugaad Jets — what you see. The camera follows your robot and leans towards where you aim; behind
 *  it the arena's layers, tiles and moving parts; in front the instruments, drawn like stickers. */
import { GADGETS, GK, ITEM_NAME, LAUNCHERS, MODES, ROBOTS, TAPES, TEAM, type Item, type LauncherK } from './data';
import { cast, clear, dist } from './field';
import { MEDALS, foes, handOf, magOf, maxHp, maxSteam, muzzleOf, reloadTime, smoky, timeLeft, trainDue, viewOf, type Bomb, type Crate, type Ev, type Game, type Robot } from './engine';
import { CREAM, FONT, INK, SHOUT, Sheet, creature, disc, dummy, face, gadget, item, kite, launcher, mix, newCanvas, parachute, part, put, robot, shade, shotArt, type C, type Pose } from './art';
import { TILE, paintTile, themeOf } from './scenery';
import { Fx, shout } from './fx';
import { stageBack, stageFront, weather } from './stage';
import { KEY, pads, type Controls } from './controls';

interface Look { kick: number; squash: number; ouch: number; glad: number; blink: number; go: number; dead: boolean }
interface Feed { a: number; b: number; how: string; t: number }
interface Banner { s: string; sub: string; col: string; t: number; life: number; size: number }
export interface Shown { me: number; ctl: Controls | null; paused?: boolean; note?: string; plain?: boolean }

const HOW: Record<string, string> = { bat: 'the bat', dash: 'a ram', sutli: 'a sutli bomb', anaar: 'an anaar', batted: 'a batted-back shot', train: 'the express', beast: 'the scrap', mirchi: 'chilli powder' };
export const howName = (h: string) => HOW[h] ?? (LAUNCHERS[h as LauncherK] ? 'the ' + LAUNCHERS[h as LauncherK].name : 'something');
export const itemName = (it: Item) => (it.t === 'launcher' ? LAUNCHERS[it.k].name + (it.tape ? ' + ' + TAPES[it.tape].name : '') : it.t === 'tape' ? TAPES[it.k].name + ' tape' : it.t === 'gadget' ? GADGETS[it.k].name + ' ×' + it.n : ITEM_NAME[it.t]);
const seg = (c: C, n: number[], w: number, col: string) => { c.beginPath(); c.moveTo(n[0], n[1]); for (let i = 2; i < n.length; i += 2) c.lineTo(n[i], n[i + 1]); c.lineWidth = w; c.strokeStyle = col; c.lineCap = c.lineJoin = 'round'; c.stroke(); };
const card = (c: C, x: number, y: number, w: number, h: number, r: number, fill: string, lw = 2.5, ink = INK) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); c.fillStyle = fill; c.fill(); if (lw) { c.lineWidth = lw; c.strokeStyle = ink; c.stroke(); } };
const txt = (c: C, s: string, x: number, y: number, size: number, col: string, align: CanvasTextAlign = 'left', weight = 800, font = FONT) => { c.font = `${weight} ${size}px ${font}`; c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, x, y); };
const inked = (c: C, s: string, x: number, y: number, size: number, col: string, align: CanvasTextAlign = 'left', font = FONT, weight = 800, edge = INK) => { c.font = `${weight} ${size}px ${font}`; c.textAlign = align; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = Math.max(3, size * 0.26); c.strokeStyle = edge; c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y); };
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** how far the camera may look past the sides of an arena, so that nobody at the edge is cut off */
const EDGE = 46;

export class View {
  c: C | null; sh = new Sheet(2); ui = new Sheet(2); fx = new Fx(this.sh);
  w = 800; h = 600; dpr = 1; safe: [number, number, number, number] = [0, 0, 0, 0];
  cam = { x: 0, y: 0, z: 1 }; private zb = 1;
  private tiles = new Map<number, HTMLCanvasElement>(); private layers: { img: HTMLCanvasElement; f: number; w: number; h: number }[] = []; private map: HTMLCanvasElement | null = null;
  private todo: (() => void)[] = []; private total = 1; private ts = 1; private key = '';
  private looks = new Map<number, Look>(); private prev = new WeakMap<object, [number, number]>();
  private feed: Feed[] = []; private banners: Banner[] = []; private toasts: { s: string; t: number; col: string }[] = []; private arcs: { pts: number[]; t: number }[] = []; private swings: { id: number; a: number; t: number }[] = [];
  private hitT = 0; private koBy: { by: number; how: string } | null = null; private t = 0; private skyT = 0; private skyX = 0;
  /** seconds a frame takes, averaged; the picture gets simpler when it stays too long */
  slow = 1 / 60; quality = 1; private wait = 0; calm = false;
  constructor(public el: HTMLCanvasElement) { let c: C | null = null; try { c = el.getContext('2d', { alpha: false }) as C | null; } catch { /* no canvas here */ } this.c = c; }

  // ------------------------------------------------------------ getting ready
  resize(w: number, h: number, dpr: number) {
    this.w = w; this.h = h; this.dpr = dpr;
    const k = dpr * this.quality; this.el.width = Math.max(1, Math.round(w * k)); this.el.height = Math.max(1, Math.round(h * k));
    this.zb = Math.sqrt((w * h) / (Math.min(w, h) < 520 ? 610000 : 790000));
    const s = Math.min(3, Math.max(1, Math.ceil(this.zb * k * 2) / 2)); if (s !== this.sh.scale) { this.sh = new Sheet(s); this.fx.setSheet(this.sh); }
    const u = Math.min(3, Math.max(1, Math.ceil(k * 1.3 * 2) / 2)); if (u !== this.ui.scale) this.ui = new Sheet(u);
  }
  /** queue everything that has to be painted before the match can be shown */
  open(g: Game, me: number) {
    this.fx.clear(); this.feed = []; this.banners = []; this.toasts = []; this.arcs = []; this.swings = []; this.looks.clear(); this.koBy = null; this.t = 0; this.skyT = 0;
    const r = g.crew[me] ?? g.crew[0]; if (r) { this.cam.x = r.x; this.cam.y = r.y; } this.cam.z = this.zb;
    this.paint(g);
  }
  get busy() { return this.todo.length > 0; }
  /** queue the painting this size of window needs; what is there already stays */
  paint(g: Game) {
    const { def } = g.w, k = this.dpr * this.quality, ts = Math.max(0.75, Math.min(1.75, Math.ceil(this.zb * k * 4) / 4)), key = `${def.id}/${ts}/${Math.round(this.w)}x${Math.round(this.h)}`;
    if (key === this.key) { if (!this.todo.length) this.total = 1; return; }
    if (!this.key.startsWith(`${def.id}/${ts}/`)) { this.tiles.clear(); this.map = null; }
    this.key = key; this.ts = ts; this.layers = []; this.todo = [];
    if (!this.c) return;
    const T = themeOf(def.id), vw = (this.w / this.zb) * 1.62, vh = (this.h / this.zb) * 1.62;
    for (const L of T.layers) this.todo.push(() => { const w = vw + Math.max(0, def.w - vw) * L.f, h = vh + Math.max(0, def.h - vh) * L.f, q = Math.min(1, this.zb * k * 0.62), e = newCanvas(w * q, h * q), c = e.getContext('2d')!; c.scale(q, q); L.draw(c, w, h); this.layers.push({ img: e, f: L.f, w, h }); });
    this.todo.push(() => { const e = newCanvas(180, (180 * def.h) / def.w), c = e.getContext('2d')!, q = 180 / def.w; c.scale(q, q); const poly = (p: number[][], col: string) => { c.beginPath(); for (const n of p) c.lineTo(n[0], n[1]); c.closePath(); c.fillStyle = col; c.fill(); }; for (const p of def.solids) poly(p, '#cbbfa6'); c.globalCompositeOperation = 'destination-out'; for (const p of def.holes) poly(p, '#000'); c.globalCompositeOperation = 'source-over'; for (const p of def.late) poly(p, '#cbbfa6'); for (const p of g.w.planks) seg(c, [p.x1, p.y1, p.x2, p.y2], 14, '#cbbfa6'); if (def.water) { c.fillStyle = 'rgba(60,180,200,.4)'; c.fillRect(0, def.water, def.w, def.h); } this.map = e; });
    const cells: [number, number, number][] = [];
    for (let ty = 0; ty * TILE < def.h; ty++) for (let tx = 0; tx * TILE < def.w; tx++) if (!this.tiles.has(ty * 100 + tx)) cells.push([tx, ty, Math.hypot((tx + 0.5) * TILE - this.cam.x, (ty + 0.5) * TILE - this.cam.y)]);
    cells.sort((a, b) => a[2] - b[2]); for (const [tx, ty] of cells) this.todo.push(() => { if (!this.tiles.has(ty * 100 + tx)) this.tiles.set(ty * 100 + tx, paintTile(g.w, tx, ty, ts)); });
    this.total = this.todo.length;
  }
  /** paint for about ms milliseconds; returns how much is done, 0…1 */
  prepare(ms = 24): number { const t0 = performance.now(); while (this.todo.length && performance.now() - t0 < ms) this.todo.shift()!(); return this.todo.length ? 1 - this.todo.length / this.total : 1; }
  /** remember where things are before a step, so frames between steps can glide */
  snap(g: Game) { for (const l of [g.crew, g.shots, g.bombs, g.crates, g.beasts] as { x: number; y: number }[][]) for (const o of l) { const p = this.prev.get(o); if (p) { p[0] = o.x; p[1] = o.y; } else this.prev.set(o, [o.x, o.y]); } if (g.kite) { const p = this.prev.get(g.kite); if (p) { p[0] = g.kite.x; p[1] = g.kite.y; } else this.prev.set(g.kite, [g.kite.x, g.kite.y]); } }
  /** a guest's own robot is drawn a little off while a correction fades */
  nudge: { o: object | null; x: number; y: number } = { o: null, x: 0, y: 0 };
  private mid(o: { x: number; y: number }, a: number): [number, number] { const p = this.prev.get(o), nx = o === this.nudge.o ? this.nudge.x : 0, ny = o === this.nudge.o ? this.nudge.y : 0; if (!p || Math.abs(o.x - p[0]) + Math.abs(o.y - p[1]) > 140) return [o.x + nx, o.y + ny]; return [p[0] + (o.x - p[0]) * a + nx, p[1] + (o.y - p[1]) * a + ny]; }
  look(id: number): Look { let l = this.looks.get(id); if (!l) this.looks.set(id, (l = { kick: 0, squash: 0, ouch: 0, glad: 0, blink: 2 + id * 0.7, go: 0, dead: false })); return l; }
  toScreen(x: number, y: number): [number, number] { return [(x - this.cam.x) * this.cam.z + this.w / 2, (y - this.cam.y) * this.cam.z + this.h / 2]; }
  /** how far the player can see, in world units */
  reach() { return Math.hypot(this.w, this.h) * 0.5 / this.cam.z; }
  banner(s: string, sub = '', col = '#ffd43b', life = 1.7, size = 1) { this.banners.push({ s, sub, col, t: 0, life, size }); if (this.banners.length > 3) this.banners.shift(); }
  toast(s: string, col = CREAM) { const o = this.toasts.find((q) => q.s === s); if (o) { o.t = 0; return; } this.toasts.push({ s, t: 0, col }); if (this.toasts.length > 3) this.toasts.shift(); }

  // ------------------------------------------------------------ what happened
  events(g: Game, evs: Ev[], me: number) {
    const F = this.fx, dust = themeOf(g.w.def.id).dust, my = g.crew[me], near = (x: number, y: number) => Math.max(0, 1 - Math.hypot(x - this.cam.x, y - this.cam.y) / 1000), quake = (x: number, y: number, k: number) => { F.shake = Math.min(1.1, F.shake + k * near(x, y)); };
    for (const e of evs) switch (e.k) {
      case 'fire': {
        const L = LAUNCHERS[e.l]; this.look(e.id).kick = 1; if (e.l === 'mirchi' || e.l === 'bijli') break;
        F.star(e.x, e.y, e.l === 'soda' || e.l === 'pichkari' ? 19 : e.l === 'charkha' || e.l === 'nutbolt' ? 10 : 13, e.l === 'soda' ? '#c9f2ff' : e.l === 'pichkari' ? '#ff8cc6' : '#ffe45e', 0.07);
        if (e.l === 'soda') { F.puffs(e.x, e.y, 4, '#e8fbff', 9, 130, 0.4); F.drops(e.x, e.y, 5, '#bfefff', 240); } else if (e.l === 'rocket') F.puffs(e.x - Math.cos(e.a) * 50, e.y - Math.sin(e.a) * 50, 5, '#c9c2d6', 10, 110, 0.6); else if (e.l === 'pichkari') { F.drops(e.x, e.y, 5, '#ff4fa3', 200); if (e.id === me) F.shake = Math.min(1, F.shake + 0.16); }
        void L; break;
      }
      case 'arc': this.arcs.push({ pts: e.pts, t: 0.09 }); if (e.pts.length > 4 && Math.random() < 0.4) F.sparks(e.pts[e.pts.length - 2], e.pts[e.pts.length - 1], 3, '#9fe8ff', 260); break;
      case 'hit': if (e.what === 'ping') { F.ring(e.x, e.y, 26, '#ffffff', 0.2, 4); break; } { const a = Math.atan2(e.ny, e.nx), col = e.l === 'pichkari' ? '#ff4fa3' : e.l === 'soda' ? '#8fd4ff' : '#ffd166'; F.sparks(e.x, e.y, e.what === 'metal' ? 6 : 4, col, e.what === 'metal' ? 340 : 260, a, 2.2); if (e.what === 'wall') F.puffs(e.x, e.y, 1.4, dust, 5, 60, 0.32); if (e.l === 'pichkari') F.drops(e.x, e.y, 7, '#ff4fa3', 210); } break;
      case 'hurt': {
        this.look(e.id).ouch = 0.22;
        if (e.id === me) { F.red = Math.min(1, F.red + 0.2 + e.dmg / 70); F.shake = Math.min(1, F.shake + Math.min(0.5, e.dmg / 90)); }
        if (e.by === me && e.id !== me) { this.hitT = 0.14; F.num(e.id, e.x, e.y, e.dmg, e.head); }
        break;
      }
      case 'ko': {
        const r = g.crew[e.id]; this.feed.push({ a: e.by, b: e.id, how: e.how, t: 0 }); if (this.feed.length > 4) this.feed.shift();
        if (r) { const P = Pal(r); F.scrap(e.x, e.y, 13, [P.a, P.b, P.a, '#aab5c2'], 420, e.vx, e.vy); F.puffs(e.x, e.y, 11, '#6d6480', 15, 190, 0.8, 40); F.sparks(e.x, e.y, 16, '#ffb703', 620); F.ring(e.x, e.y, 92, CREAM, 0.32, 7); F.star(e.x, e.y, 44, '#fff6d0', 0.12); F.say(e.how === 'batted' ? 'six' : 'ko', e.x, e.y - 40, e.how === 'batted' ? '#ffd43b' : '#ff8fa3', 0.95); quake(e.x, e.y, 0.5); }
        if (e.id === me) this.koBy = { by: e.by, how: e.how }; else if (e.by === me && r) { this.look(me).glad = 1.4; this.toast(`Knocked out ${r.name}`, '#ffd43b'); }
        break;
      }
      case 'medal': if (e.id === me) { const m = MEDALS[e.m]; if (m) this.banner(m.name, m.text, e.m === 'six' ? '#8be0d4' : '#ffd43b', 1.8, 0.8); } break;
      case 'boom': if (e.what === 'smoke') { F.puffs(e.x, e.y, 14, '#cfc9d8', 22, 150, 0.9); break; } if (e.what === 'puff') { F.puffs(e.x, e.y, 5, '#8d86a0', 12, 120, 0.5); F.star(e.x, e.y, 26, '#ffb347', 0.1); break; } F.boom(e.x, e.y, e.r, e.what === 'rocket' ? '#ff6b3d' : e.what === 'spark' ? '#ffb347' : '#ff8c1a'); quake(e.x, e.y, e.r / 190); if (e.r > 85) F.say('boom', e.x, e.y - e.r * 0.5, '#ffd43b', Math.min(1.15, 0.55 + e.r / 230)); else F.say('crack', e.x, e.y - 26, '#ffb347', 0.5, 0.2); break;
      case 'bounce': if (e.what === 'stick') F.sparks(e.x, e.y, 4, '#ffd166', 160); else if (e.what !== 'dhuan') F.sparks(e.x, e.y, 3, '#e9eef2', 200); break;
      case 'bat': this.swings.push({ id: e.id, a: e.a, t: 0 }); break;
      case 'six': F.star(e.x, e.y, 26, '#fff6d0', 0.12); F.ring(e.x, e.y, 40, '#ffd43b', 0.26, 5); F.say('bat', e.x, e.y - 24, '#8be0d4', 0.7); break;
      case 'whack': F.star(e.x, e.y, 30, '#fff6d0', 0.12); F.sparks(e.x, e.y, 9, '#ffd166', 420); F.say('bat', e.x, e.y - 24, '#ffb347', 0.72, 0.65); quake(e.x, e.y, 0.16); break;
      case 'dash': F.ring(e.x, e.y, 38, '#ffffff', 0.24, 5); F.puffs(e.x - Math.cos(e.a) * 14, e.y - Math.sin(e.a) * 14 + 8, 7, '#ffffff', 10, 150, 0.45); break;
      case 'land': { const l = this.look(e.id), r = g.crew[e.id]; l.squash = Math.min(0.34, e.v / 1500); if (r && e.v > 330) F.puffs(r.x, r.y + 24, 2 + e.v / 190, dust, 6, 90, 0.34); break; }
      case 'splash': F.drops(e.x, e.y, 6 + e.v / 45, '#d6fbf4', 120 + e.v * 0.55); F.ring(e.x, e.y, 34, '#d6fbf4', 0.4, 4); if (e.v > 380) F.say('splash', e.x, e.y - 34, '#9ff0ea', 0.7, 0.6); break;
      case 'pick': F.ring(e.x, e.y, 34, '#ffffff', 0.26, 4); F.sparks(e.x, e.y, 6, '#fff3d6', 200); if (e.id === me) this.toast(itemName(e.item), e.item.t === 'oil' ? '#8ee59a' : e.item.t === 'launcher' && LAUNCHERS[e.item.k].tier === 2 ? '#ffd43b' : CREAM); break;
      case 'crate': if (e.sky) { this.toast('Something special is floating down', '#ffd43b'); this.skyT = 9; this.skyX = e.x; } break;
      case 'spawn': F.ring(e.x, e.y, 56, '#ffffff', 0.36, 6); F.puffs(e.x, e.y + 10, 8, '#ffffff', 14, 120, 0.5); this.look(e.id).ouch = 0; if (e.id === me) { this.koBy = null; this.cam.x += (e.x - this.cam.x) * 0.5; this.cam.y += (e.y - this.cam.y) * 0.5; } break;
      case 'gong': F.say('gong', e.x, e.y - 70, '#ffd43b', 1.2); quake(e.x, e.y, 0.4); break;
      case 'bell': this.banner('Train!', 'keep off the tracks', '#ff8fa3', 2.2, 0.8); break;
      case 'kite': if (e.what === 'grab') { const r = g.crew[e.id]; F.ring(g.kite!.x, g.kite!.y, 70, '#ffd43b', 0.4, 7); if (e.id === me) this.banner('You have the kite!', 'keep it away from them', '#ffd43b', 1.6, 0.75); else if (r) this.toast(`${r.name} has the kite`, '#ffd43b'); } else if (e.what === 'drop') this.toast('The kite is loose', '#ffd43b'); break;
      case 'fountain': F.star(e.x, e.y, 24, '#fff6d0', 0.12); F.say('crack', e.x + e.nx * 40, e.y + e.ny * 40 - 10, '#ffb347', 0.6); break;
      case 'wave': if (e.what === 'start') this.banner(`Wave ${e.n}`, e.n % 5 === 0 ? 'something big is coming' : '', e.n % 5 === 0 ? '#ff8fa3' : '#ffd43b', 2, 1.1); else this.banner('All quiet!', `wave ${e.n} done — repairs and refills`, '#8ee59a', 2.4, 0.9); break;
      case 'beast': if (e.what === 'out') { F.scrap(e.x, e.y, e.b === 'haathi' ? 30 : 6, e.b === 'machhar' ? ['#6a994e', '#c3ced8'] : e.b === 'kauwa' ? ['#3f4654', '#e2a72e'] : ['#93a0b2', '#d7263d', '#ffd166'], e.b === 'haathi' ? 620 : 300); F.puffs(e.x, e.y, e.b === 'haathi' ? 26 : 5, '#6d6480', e.b === 'haathi' ? 44 : 9, e.b === 'haathi' ? 330 : 120, 0.7); if (e.b === 'haathi') { F.boom(e.x, e.y, 190); quake(e.x, e.y, 1.1); this.banner('Haathi down!', '', '#8ee59a', 2, 1); } } else if (e.what === 'in' && e.b === 'haathi') this.banner('Haathi!', 'an iron elephant with a cannon for a trunk', '#ff8fa3', 2.6, 1); else if (e.what === 'hurt') F.sparks(e.x, e.y, 5, '#ffd166', 300); break;
      case 'go': this.banner(g.rules.mode === 'siege' ? 'Hold the yard!' : g.rules.mode === 'patang' ? 'Catch the kite!' : 'Shuru!', '', '#ffd43b', 1.2, 1.25); break;
      case 'over': this.banner('Khel khatam!', '', '#ffd43b', 3, 1.2); break;
      default: break;
    }
    void my;
  }

  // ------------------------------------------------------------ one frame
  frame(g: Game, dt: number, a: number, s: Shown) {
    const c = this.c; if (!c) return;
    this.t += dt; const t = this.t, me = g.crew[s.me] as Robot | undefined, { def } = g.w, K = this.dpr * this.quality;
    this.watch(dt, s);
    this.camera(g, dt, a, s, me);
    const { x: cx, y: cy, z } = this.cam, vw = this.w / z, vh = this.h / z, L = cx - vw / 2, Tp = cy - vh / 2, x1 = L + vw, y1 = Tp + vh;
    // behind everything
    c.setTransform(K, 0, 0, K, 0, 0); c.imageSmoothingEnabled = true;
    if (!this.layers.length) { c.fillStyle = '#2b2333'; c.fillRect(0, 0, this.w, this.h); }
    for (const l of this.layers) { const px = -L * l.f * z, py = l.f ? Math.max(-Tp * l.f * z, this.h - l.h * z) : 0; if (l.f && this.quality < 0.62 && l.f < 0.3) continue; c.drawImage(l.img, px, Math.min(py, l.f ? 60 : 0), Math.max(l.w * z, this.w), Math.max(l.h * z, this.h)); }
    // the arena
    const jx = this.calm ? 0 : (Math.sin(t * 71) + Math.sin(t * 43)) * this.fx.shake * 5, jy = this.calm ? 0 : (Math.cos(t * 63) + Math.sin(t * 51)) * this.fx.shake * 5, ox = this.w / 2 - cx * z + jx, oy = this.h / 2 - cy * z + jy, rnd = (v: number) => Math.round(v * K) / K;
    for (let ty = Math.max(0, Math.floor((Tp - 12) / TILE)); ty * TILE < Math.min(def.h, y1 + 12); ty++) for (let tx = Math.max(0, Math.floor((L - 12) / TILE)); tx * TILE < Math.min(def.w, x1 + 12); tx++) {
      let e = this.tiles.get(ty * 100 + tx); if (!e) { e = paintTile(g.w, tx, ty, this.ts); this.tiles.set(ty * 100 + tx, e); }
      const X = rnd(tx * TILE * z + ox), Y = rnd(ty * TILE * z + oy); c.drawImage(e, X, Y, rnd((tx + 1) * TILE * z + ox) - X, rnd((ty + 1) * TILE * z + oy) - Y);
    }
    // below the map: solid ground
    const by = def.h * z + oy; if (by < this.h) { c.fillStyle = themeOf(def.id).front(0); c.fillRect(0, by - 1, this.w, this.h - by + 2); } const rx = def.w * z + ox; if (rx < this.w || ox > 0) { c.fillStyle = themeOf(def.id).ink; if (rx < this.w) c.fillRect(rx, 0, this.w - rx, this.h); if (ox > 0) c.fillRect(0, 0, ox, this.h); }
    c.setTransform(K * z, 0, 0, K * z, K * ox, K * oy);
    this.effects(g, dt, a, L, x1);
    stageBack(c, this.sh, g, t, L - 20, x1 + 20);
    if (g.kite && g.kite.by < 0) this.kiteAt(c, g, a, t);
    if (g.lesson?.mark) { const [mx, my] = g.lesson.mark; for (const k of [0, 0.5]) { const q = (t * 0.8 + k) % 1; c.globalAlpha = 1 - q; c.lineWidth = 6 * (1 - q) + 1; c.strokeStyle = '#ffd43b'; c.beginPath(); c.arc(mx, my, 18 + q * 40, 0, 6.283); c.stroke(); } c.globalAlpha = 1; part2(c, mx, my - 74 + Math.sin(t * 5) * 7, '#ffd43b', Math.PI / 2); }
    for (const q of g.crates) { const [x, y] = this.mid(q, a); if (x > L - 80 && x < x1 + 80 && y > Tp - 120 && y < y1 + 80) this.crate(c, q, x, y, t); }
    this.fx.draw(c, true, L, Tp, x1, y1);
    for (const b of g.bombs) this.bomb(c, b, a, t);
    for (const b of g.beasts) { const [x, y] = this.mid(b, a); c.save(); c.translate(x, y); if (b.hurt > 0) c.scale(1.08, 0.94); creature(c, b.k, t + b.id, b.face, b.hp / b.max); c.restore(); }
    for (const r of g.crew) if (r !== me) this.robot(c, g, r, a, t, me);
    if (me) this.robot(c, g, me, a, t, me);
    this.flying(c, g, a, t);
    this.fx.draw(c, false, L, Tp, x1, y1);
    this.clouds(c, g, t);
    stageFront(c, g, t, L, Tp, x1, y1);
    if (me && me.dead <= 0 && s.ctl && s.ctl.device !== 'mouse' && !s.paused && !s.plain) this.sight(c, g, me, a);
    for (const r of g.crew) this.plate(c, g, r, a, me);
    this.fx.drawWords(c);
    c.setTransform(K, 0, 0, K, 0, 0);
    if (this.fx.rich > 0.45) weather(c, def.id, t, this.w, this.h, cx * z, cy * z, this.fx.rich);
    if (!s.plain) this.hud(c, g, dt, s, me);
  }
  /** drop detail when frames take too long, bring it back when there is room */
  private watch(dt: number, s: Shown) {
    this.slow += (dt - this.slow) * 0.04; this.wait -= dt;
    if (this.wait > 0 || s.paused || this.t < 2.5 || this.busy) return;
    if (this.slow > 1 / 41 && this.quality > 0.56) { this.fx.rich = Math.max(0.35, this.fx.rich - 0.3); if (this.fx.rich < 0.75) { this.quality = Math.max(0.55, this.quality - 0.15); this.resize(this.w, this.h, this.dpr); } this.wait = 3; }
    else if (this.slow < 1 / 56 && this.fx.rich < 1) { this.fx.rich = Math.min(1, this.fx.rich + 0.15); this.wait = 5; }
  }
  private camera(g: Game, dt: number, a: number, s: Shown, me?: Robot) {
    const { def } = g.w; let tx = this.cam.x, ty = this.cam.y, zoom = 1;
    const who = me && me.dead <= 0 ? me : this.koBy && g.crew[this.koBy.by]?.dead <= 0 && me && me.dead < 1.6 ? null : me ? null : g.crew.filter((r) => r.dead <= 0 && !r.gone).sort((p, q) => q.score - p.score || p.id - q.id)[0];
    if (who) {
      const [x, y] = this.mid(who, a); zoom = Math.min(1.6, viewOf(who)); tx = x; ty = y - 12;
      let lean = 0.17; const ctl = s.ctl; let mx = Math.cos(who.aim), my = Math.sin(who.aim);
      if (who === me && ctl?.device === 'mouse') { mx = ((ctl.mx - this.w / 2) / this.w) * 2; my = ((ctl.my - this.h / 2) / this.h) * 2; lean = 0.2; } else if (who !== me) lean = 0.05;
      tx += mx * lean * (this.w / this.zb) * (0.6 + zoom * 0.4); ty += my * lean * (this.h / this.zb) * (0.6 + zoom * 0.4);
    }
    const zmin = Math.max(this.w / def.w, this.h / (def.h + 140)), z = Math.max(zmin, this.zb / zoom); this.cam.z += (z - this.cam.z) * (1 - Math.exp(-dt * 4.5));
    const k = 1 - Math.exp(-dt * (who ? 9 : 2)); this.cam.x += (tx - this.cam.x) * k; this.cam.y += (ty - this.cam.y) * k;
    const hw = this.w / 2 / this.cam.z, hh = this.h / 2 / this.cam.z, foot = s.ctl?.device === 'touch' ? 70 : 0; this.cam.x = hw * 2 >= def.w ? def.w / 2 : Math.max(hw - EDGE, Math.min(def.w - hw + EDGE, this.cam.x)); this.cam.y = hh * 2 >= def.h + 140 ? def.h - hh : Math.max(hh - 140, Math.min(def.h - hh + foot, this.cam.y));
  }

  // ------------------------------------------------------------ things
  private effects(g: Game, dt: number, a: number, x0: number, x1: number) {
    const F = this.fx, every = (n: number) => Math.random() < n * dt;
    for (const r of g.crew) {
      const l = this.look(r.id); l.kick = Math.max(0, l.kick - dt * 9); l.squash = Math.max(0, l.squash - dt * 2.4); l.ouch = Math.max(0, l.ouch - dt); l.glad = Math.max(0, l.glad - dt); l.blink -= dt; if (l.blink < -0.12) l.blink = 1.5 + Math.random() * 3.5; l.go += ((r.jet ? 1 : 0) - l.go) * Math.min(1, dt * 14);
      if (r.dead > 0 || r.gone || r.x < x0 - 80 || r.x > x1 + 80) continue;
      const [x, y] = this.mid(r, a);
      if (r.jet && every(62)) F.steam(x - r.face * (27 + (Math.random() - 0.5) * 6), y + 17, r.vx * 0.25 - r.face * 14, 230 + r.vy * 0.3, 6.5, r.boost > 0 ? '#c9f2ff' : '#ffffff');
      if (r.jet && dist(g.w.f, x, y + 60) < 26 && every(24)) F.puffs(x - r.face * 24, y + 60, 1, themeOf(g.w.def.id).dust, 7, 120, 0.4);
      if (r.dash > 0 && every(80)) F.steam(x - r.ddx * 22, y - r.ddy * 22, -r.ddx * 200, -r.ddy * 200, 8);
      if (r.burn > 0 && every(16)) F.puffs(x, y - 18, 1, '#d62828', 6, 40, 0.5, 60); if (r.slow > 0 && every(12)) F.sparks(x, y - 6, 1, '#caf0f8', 90, 0, 6.28, 60); if (r.hp < maxHp(r) * 0.32 && every(9)) F.puffs(x, y - 20, 1, '#59506b', 6, 30, 0.8, 70); if (r.wet && every(6)) F.ring(x + (Math.random() - 0.5) * 20, y - 20, 7, '#d6fbf4', 0.5, 2);
    }
    for (const s of g.shots) {
      if (s.l === 'rocket') { const [x, y] = this.mid(s, a), v = Math.hypot(s.vx, s.vy) || 1; if (every(60)) F.puffs(x - (s.vx / v) * 26, y - (s.vy / v) * 26, 1, '#c9c2d6', 7, 24, 0.55); if (every(70)) F.sparks(x - (s.vx / v) * 24, y - (s.vy / v) * 24, 1, '#ffb703', 260, Math.atan2(-s.vy, -s.vx), 0.9); }
      else if (s.l === 'chakri') { if (every(50)) F.sparks(s.x, s.y, 1, Math.random() < 0.5 ? '#ff8fd0' : '#ffd43b', 220); }
      if (s.tape === 'phataka' && every(20)) F.sparks(s.x, s.y, 1, '#ffb703', 120); if (s.tape === 'kulfi' && every(22)) F.sparks(s.x, s.y, 1, '#caf0f8', 60);
    }
    for (const b of g.bombs) { if (b.k === 'sutli' && every(40)) F.sparks(b.x + 7, b.y - 12, 1, '#ffb703', 150, -1.2, 1.6, 200); if (b.lit > 0 && every(170)) { const q = Math.atan2(b.ny, b.nx); F.sparks(b.x + b.nx * 8, b.y + b.ny * 8, 2, Math.random() < 0.3 ? '#ff8fd0' : '#ffd43b', 640, q, 1.15, 420); if (Math.random() < 0.16) F.puffs(b.x + b.nx * 60, b.y + b.ny * 60, 1, '#ffb347', 8, 80, 0.3); } }
    for (const l of g.w.def.lifts || []) if (l.x + l.w > x0 && l.x < x1 && every(26)) F.steam(l.x + 20 + Math.random() * (l.w - 40), l.y + l.h - 10, 0, -330 - Math.random() * 200, 11);
    F.step(dt, g.w);
  }
  private robot(c: C, g: Game, r: Robot, a: number, t: number, me?: Robot) {
    if (r.dead > 0 || r.gone) return;
    if (r.ai < 0) { const [x, y] = this.mid(r, a), l = this.look(r.id); c.save(); c.translate(x, y); c.translate(0, 26); c.rotate(l.ouch > 0 ? Math.sin(t * 50) * 0.12 : 0); c.translate(0, -26); put(c, this.sh.edge('tins', [-34, -44, 34, 32], dummy, 4, CREAM)); put(c, this.sh.get('tins', [-34, -44, 34, 32], dummy)); c.restore(); return; }
    const [x, y] = this.mid(r, a), l = this.look(r.id), h = r.slots[r.cur], team = r.team >= 0 && g.rules.teams, edge = team ? TEAM[r.team].light : r === me ? '#ffffff' : CREAM;
    const p: Pose = { look: r.look, paint: r.paint, face: r.face, aim: r.aim, vx: r.vx, vy: r.vy, ground: r.ground, walk: r.walk, go: l.go, t: t + r.id * 3.1, mood: l.ouch > 0 ? 'ouch' : l.glad > 0 || (g.phase === 'over' && g.win.includes(r.id)) ? 'glad' : r.inp.fire || r.batT > 0 ? 'cross' : 'calm', blink: l.blink < 0, held: g.rules.batsOnly || !h ? null : h.k, tape: h?.tape ?? null, spin: r.spin, bat: r.batT > 0 ? 1 - r.batT / 0.2 : g.rules.batsOnly ? 0.02 : -1, kick: l.kick, load: r.reload > 0 && h ? Math.sin(Math.PI * Math.min(1, r.reload / reloadTime(r, h))) : 0, squash: l.squash };
    if (g.rules.batsOnly && r.batT <= 0) p.bat = 0.12;
    c.save(); c.translate(x, y);
    if (r.boost > 0) { c.globalAlpha = 0.35 + Math.sin(t * 9) * 0.12; disc(c, 0, 0, 44, '#9fe8ff'); c.globalAlpha = 1; }
    robot(c, this.sh, p, edge);
    if (r.shield > 0) { c.globalAlpha = 0.85; for (let i = 0; i < 3; i++) { const q = t * 2.4 + (i * 6.283) / 3; c.save(); c.translate(Math.cos(q) * 40, Math.sin(q) * 36); part(c, 'M8 2l8 4', '#3b3148', { line: 3, w: 1.4 }); disc(c, 0, 0, 9 * (0.5 + r.shield / 120), '#5d6272', 2); c.restore(); } c.globalAlpha = 1; }
    if (r.safe > 0) { c.globalAlpha = 0.28 + 0.2 * Math.sin(t * 16); disc(c, 0, -2, 46, '#ffffff'); c.globalAlpha = 0.9; c.lineWidth = 3; c.strokeStyle = '#ffffff'; c.setLineDash([12, 9]); c.lineDashOffset = -t * 50; c.beginPath(); c.arc(0, -2, 46, 0, 6.283); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; }
    if (g.kite?.by === r.id) { const k = Math.sin(t * 2) * 10; seg(c, [0, -34, k * 0.5, -66, k, -92], 2, INK); c.save(); c.translate(k, -108); c.scale(0.92, 0.92); kite(c, t); c.restore(); }
    c.restore();
  }
  private plate(c: C, g: Game, r: Robot, a: number, me?: Robot) {
    if (r.dead > 0 || r.gone || r.ai < 0) return;
    const [x, y] = this.mid(r, a), z = this.cam.z, k = Math.max(1, 0.86 / z), team = r.team >= 0 && g.rules.teams, mate = !!me && r !== me && !foes(g, me, r), top = y - 58 - (g.kite?.by === r.id ? 86 : 0);
    if (me && r !== me && !mate && smoky(g, me.x, me.y, r.x, r.y)) return;
    c.save(); c.translate(x, top); c.scale(k, k);
    if (r === me) { const b = Math.sin(this.t * 5) * 2.5; part(c, `M-7 ${-8 + b}h14l-7 9z`, team ? TEAM[r.team].col : '#ffd43b', { w: 2.4, k: 0 }); }
    else { inked(c, r.name, 0, -10, 13, team ? TEAM[r.team].light : mate ? '#b8f2c0' : '#ffffff', 'center'); const q = Math.max(0, r.hp / maxHp(r)); card(c, -23, -1, 46, 7, 3, INK, 0); if (q > 0.02) card(c, -21, 1, 42 * q, 3.4, 1.4, q > 0.5 ? '#6fd07c' : q > 0.25 ? '#ffb703' : '#ff5d5d', 0); }
    c.restore();
  }
  private crate(c: C, q: Crate, x: number, y: number, t: number) {
    const it = q.item, big = it.t === 'launcher' && (LAUNCHERS[it.k].tier === 2 || !!it.tape), key = `i${it.t}${'k' in it ? it.k : ''}${'tape' in it ? it.tape : ''}`, dr = (d: C) => item(d, it), B: [number, number, number, number] = [-46, -34, 46, 28], bob = q.chute ? 0 : Math.sin(t * 2.6 + q.id) * 2.6, fade = q.life < 4 ? 0.45 + 0.55 * Math.abs(Math.sin(t * 7)) : 1;
    c.save(); c.translate(x, y); c.globalAlpha = fade;
    if (big && !q.chute) { c.save(); c.translate(0, -8 + bob); c.rotate(t * 0.7); c.fillStyle = 'rgba(255,212,59,.42)'; c.beginPath(); for (let i = 0; i < 10; i++) { const A = (i / 10) * 6.283; c.moveTo(0, 0); c.lineTo(Math.cos(A) * 50, Math.sin(A) * 50); c.lineTo(Math.cos(A + 0.3) * 50, Math.sin(A + 0.3) * 50); } c.fill(); c.restore(); }
    if (!q.chute) { c.fillStyle = 'rgba(20,8,30,.28)'; c.beginPath(); c.ellipse(0, 14, 22 - bob, 4.5, 0, 0, 6.283); c.fill(); }
    if (q.chute) { c.save(); c.rotate(Math.sin(t * 1.7 + q.id) * 0.12); c.translate(0, -8); parachute(c, '#e4572e'); c.restore(); }
    c.translate(0, -7 + bob); const k = it.t === 'launcher' ? 0.82 : 0.86; c.scale(k, k); put(c, this.sh.edge(key, B, dr, 4, big ? '#ffe27a' : it.t === 'oil' ? '#c9f7cf' : CREAM)); put(c, this.sh.get(key, B, dr)); c.restore();
  }
  private bomb(c: C, b: Bomb, a: number, t: number) {
    const [x, y] = this.mid(b, a); c.save(); c.translate(x, y); const hot = b.k === 'sutli' && b.t < 0.7;
    if (b.k === 'sutli') { const s = hot ? 1 + Math.abs(Math.sin(t * 26)) * 0.24 : 1; c.scale(s, s); if (hot) { c.globalAlpha = 0.5; disc(c, 0, 0, 17, '#ff5d5d'); c.globalAlpha = 1; } }
    c.rotate(b.stuck ? Math.atan2(b.ny, b.nx) + Math.PI / 2 : b.rot); if (b.stuck) { c.translate(0, -8); if (b.lit <= 0 && Math.sin(t * 6 + b.id) > 0.3) { c.globalAlpha = 0.55; disc(c, 0, -11, 7, '#ff5d5d'); c.globalAlpha = 1; } }
    const e = this.sh.edge('g' + b.k, [-16, -22, 16, 16], (d) => gadget(d, b.k), 3, b.batted ? '#8be0d4' : CREAM); put(c, e); put(c, this.sh.get('g' + b.k, [-16, -22, 16, 16], (d) => gadget(d, b.k))); c.restore();
  }
  private kiteAt(c: C, g: Game, a: number, t: number) { const [x, y] = this.mid(g.kite!, a); c.save(); c.translate(x, y); c.save(); c.rotate(t * 0.5); c.fillStyle = 'rgba(255,212,59,.4)'; c.beginPath(); for (let i = 0; i < 12; i++) { const A = (i / 12) * 6.283; c.moveTo(0, 0); c.lineTo(Math.cos(A) * 84, Math.sin(A) * 84); c.lineTo(Math.cos(A + 0.26) * 84, Math.sin(A + 0.26) * 84); } c.fill(); c.restore(); c.scale(1.25, 1.25); kite(c, t); c.restore(); }
  private flying(c: C, g: Game, a: number, t: number) {
    const F = this.fx; void F;
    for (const s of g.shots) {
      const [x, y] = this.mid(s, a), v = Math.hypot(s.vx, s.vy) || 1, ux = s.vx / v, uy = s.vy / v, ang = Math.atan2(s.vy, s.vx);
      if (s.l === 'mirchi') { const q = Math.min(1, s.life / 0.2); c.globalAlpha = 0.78 * q; const n = s.id % 3, k = this.sh.get(`chilli${n}`, [-22, -22, 22, 22], (d) => { for (const [r, col] of [[19, '#7a0c14'], [16, '#c1121f'], [11, '#f2552c']] as [number, string][]) { d.fillStyle = col; d.beginPath(); for (let i = 0; i < 6; i++) { const A = (i / 6) * 6.283 + n; d.moveTo(0, 0); d.arc(Math.cos(A) * r * 0.5, Math.sin(A) * r * 0.5, r * 0.55, 0, 6.283); } d.fill(); } }); c.save(); c.translate(x, y); c.rotate(s.id + s.age * 3); c.scale(s.r / 15, s.r / 15); put(c, k); c.restore(); c.globalAlpha = 1; continue; }
      const long = Math.min(v * s.age, s.l === 'pichkari' ? 230 : s.l === 'rocket' || s.l === 'chakri' || s.l === 'bolt' ? 0 : s.l === 'stapler' ? 64 : 46), col = s.batted ? '#8be0d4' : s.l === 'pichkari' ? '#ff4fa3' : s.l === 'soda' ? '#8fd4ff' : s.l === 'stapler' ? '#ffffff' : s.l === 'charkha' ? '#d9f99d' : s.l === 'goti' ? '#ff9a8a' : '#ffc62e';
      if (long > 4) { const w = s.l === 'pichkari' ? 7 : 5; c.fillStyle = col; c.globalAlpha = 0.72; c.beginPath(); c.moveTo(x - uy * w * 0.5, y + ux * w * 0.5); c.lineTo(x + uy * w * 0.5, y - ux * w * 0.5); c.lineTo(x - ux * long, y - uy * long); c.fill(); c.globalAlpha = 1; }
      if (s.l === 'chakri') { c.globalAlpha = 0.4; disc(c, x, y, 19, '#ff8fd0'); c.globalAlpha = 1; }
      const L = s.l, b: [number, number, number, number] = [-34, -14, 26, 14]; c.save(); c.translate(x, y); c.rotate(L === 'chakri' ? t * 24 : L === 'goti' || L === 'nutbolt' ? s.age * 16 : ang); if (s.batted) put(c, this.sh.edge('s' + L, b, (d) => shotArt(d, L), 3, '#8be0d4')); put(c, this.sh.get('s' + L, b, (d) => shotArt(d, L))); c.restore();
    }
    // lightning
    this.arcs = this.arcs.filter((q) => (q.t -= 1 / 60) > 0);
    for (const q of this.arcs) for (const [w, col] of [[8, 'rgba(76,201,240,.45)'], [4.4, '#4cc9f0'], [1.8, '#f4feff']] as [number, string][]) { c.beginPath(); c.lineJoin = 'bevel'; for (let i = 0; i + 3 < q.pts.length; i += 2) { const [ax, ay, bx, by] = q.pts.slice(i, i + 4), n = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 24)); c.moveTo(ax, ay); for (let k = 1; k <= n; k++) { const e = k < n ? 13 : 0, z = Math.sin((q.pts[2] + k * 37 + Math.floor(t * 30) * 17) * 12.9); c.lineTo(ax + ((bx - ax) * k) / n + z * e, ay + ((by - ay) * k) / n + Math.cos(z * 91) * e); } } c.lineWidth = w; c.strokeStyle = col; c.stroke(); }
    // the sweep of a bat
    this.swings = this.swings.filter((q) => (q.t += 1 / 60) < 0.24);
    for (const q of this.swings) { const r = g.crew[q.id]; if (!r || r.dead > 0) continue; const [x, y] = this.mid(r, a), k = q.t / 0.24, f = r.face; c.save(); c.translate(x, y); c.globalAlpha = (1 - k) * 0.85; c.beginPath(); const a0 = r.aim - 1.5 * f, a1 = r.aim + (-1.5 + 3 * Math.min(1, k * 1.7)) * f; c.arc(0, 0, 66, a0, a1, f < 0); c.arc(0, 0, 40 + k * 10, a1, a0, f > 0); c.closePath(); c.fillStyle = '#fff6d8'; c.fill(); c.restore(); }
  }
  private clouds(c: C, g: Game, t: number) { for (const q of g.clouds) { const k = Math.min(1, q.t / 1.2); c.globalAlpha = 0.93 * k; for (const [r, col] of [[1, '#6d6480'], [0.94, '#b9b2c9'], [0.8, '#dcd7e6']] as [number, string][]) { c.fillStyle = col; c.beginPath(); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283 + q.id + t * 0.12, d = q.r * 0.56 * r; c.moveTo(q.x, q.y); c.arc(q.x + Math.cos(a) * d + (1 - r) * 30, q.y + Math.sin(a) * d - (1 - r) * 60, q.r * 0.48 * r, 0, 6.283); } c.arc(q.x, q.y, q.r * 0.6 * r, 0, 6.283); c.fill(); } c.globalAlpha = 1; } }
  /** a dotted line where the shot would go, for sticks and thumbs */
  private sight(c: C, g: Game, me: Robot, a: number) { const h = me.slots[me.cur]; if (!h || g.rules.batsOnly) return; const [x, y] = this.mid(me, a), dx = x - me.x, dy = y - me.y, [mx, my] = muzzleOf(me, LAUNCHERS[h.k].len), R = Math.min(LAUNCHERS[h.k].range[2], 520), q = cast(g.w.f, mx, my, mx + Math.cos(me.aim) * R, my + Math.sin(me.aim) * R, 1) * R; for (let d = 16; d < q; d += 26) { c.globalAlpha = 0.75 * (1 - d / R); disc(c, mx + dx + Math.cos(me.aim) * d, my + dy + Math.sin(me.aim) * d, 2.4, '#ffffff'); } c.globalAlpha = 1; }

  // ------------------------------------------------------------ instruments
  private hud(c: C, g: Game, dt: number, s: Shown, me?: Robot) {
    const W = this.w, H = this.h, [st, sr, sb, sl] = this.safe, touch = s.ctl?.device === 'touch', u = Math.max(0.66, Math.min(1.2, Math.min(W, H * 1.35) / 860)), t = this.t, F = this.fx;
    // hurt: red at the edges
    const low = me && me.dead <= 0 && me.hp < maxHp(me) * 0.3 ? 0.28 + Math.sin(t * 6) * 0.12 : 0, red = Math.max(F.red * 0.75, low);
    if (red > 0.02) { const G = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.56); G.addColorStop(0, 'rgba(214,40,40,0)'); G.addColorStop(1, `rgba(214,40,40,${Math.min(0.85, red)})`); c.fillStyle = G; c.fillRect(0, 0, W, H); }
    this.scores(c, g, me, u, st);
    this.minimap(c, g, me, u, touch, st, sl);
    this.pointers(c, g, me, u);
    if (me) {
      if (touch) this.gauge(c, g, me, sl + 46 * u + 8, st + 46 * u + 8, 42 * u); else this.gauge(c, g, me, sl + 74 * u, H - sb - 74 * u, 56 * u);
      if (touch) this.thumbs(c, g, me, s.ctl!); else this.arms(c, g, me, u, sr, sb);
      if (me.dead <= 0 && me.near >= 0 && g.phase === 'play') this.offer(c, g, me, u, s, touch);
      if (me.dead > 0 && g.phase === 'play' && g.t > 1) this.fallen(c, g, me, u);
    }
    this.log(c, g, dt, u, sr, st, touch);
    if (this.skyT > 0) { this.skyT -= dt; const [x] = this.toScreen(this.skyX, 0); if (Math.sin(t * 8) > -0.4) part2(c, Math.max(30, Math.min(W - 30, x)), st + (H > W ? 128 : 78) * u, '#ffd43b', -Math.PI / 2); }
    // banners
    const down = !!me && me.dead > 0 && g.phase === 'play';
    this.banners = this.banners.filter((b) => (b.t += dt) < b.life && !down);
    let y = H * 0.23 + (H > W ? 30 : 0);
    for (const b of this.banners) { const k = b.t < 0.14 ? 0.4 + (b.t / 0.14) * 0.75 : b.t < 0.22 ? 1.15 - ((b.t - 0.14) / 0.08) * 0.15 : 1, f = b.t > b.life - 0.3 ? (b.life - b.t) / 0.3 : 1, z = Math.min(56 * u * b.size, (W * 0.9) / Math.max(4, b.s.length * 0.62)); c.save(); c.globalAlpha = f; c.translate(W / 2, y); c.rotate(-0.03); c.scale(k, k); shout(c, b.s, z, b.col); if (b.sub) inked(c, b.sub, 0, z * 0.86, Math.max(12, 17 * u), CREAM, 'center'); c.restore(); y += z * (b.sub ? 1.75 : 1.2); }
    // little notes
    this.toasts = this.toasts.filter((b) => (b.t += dt) < 2.1 && !down);
    let ty = touch ? H * (H > W ? 0.6 : 0.68) : H - sb - 30 * u; for (const b of [...this.toasts].reverse()) { c.globalAlpha = b.t > 1.7 ? (2.1 - b.t) / 0.4 : 1; inked(c, b.s, W / 2, ty - Math.min(1, b.t * 8) * 4, Math.max(13, 18 * u), b.col, 'center'); ty -= 25 * u; } c.globalAlpha = 1;
    if (g.phase === 'ready') { const n = Math.ceil(g.phaseT - 0.1), k = 1 - ((g.phaseT - 0.1) % 1); if (n > 0 && n <= 3 && !g.lesson) { c.save(); c.translate(W / 2, H * 0.4); c.scale(1.5 - k * 0.6, 1.5 - k * 0.6); c.globalAlpha = Math.min(1, 1.6 - k * 1.3); shout(c, String(n), 110 * u, '#ffd43b'); c.restore(); } }
    if (s.note) { const z = Math.max(12.5, 16 * u); c.font = `800 ${z}px ${FONT}`; const lines = s.note.split('\n'), w = Math.min(W - 24, Math.max(...lines.map((q) => c.measureText(q).width)) + 34), h = lines.length * z * 1.4 + 16, yy = st + (H > W ? 150 : 74) * u; card(c, W / 2 - w / 2, yy, w, h, 10, CREAM, 3); lines.forEach((q, i) => txt(c, q, W / 2, yy + 8 + z * 0.75 + i * z * 1.4, z, INK, 'center')); }
    if (s.ctl && s.ctl.device === 'mouse' && s.ctl.known && !s.paused) this.cross(c, me, s.ctl, dt, u);
  }
  private gauge(c: C, g: Game, r: Robot, x: number, y: number, R: number) {
    const hp = Math.max(0, r.hp / maxHp(r)), st = r.steam / maxSteam(g, r), A0 = Math.PI * 0.75, A = Math.PI * 1.5, free = r.boost > 0 || g.rules.steam === 0;
    disc(c, x + 2, y + 4, R + 4, 'rgba(20,8,30,.35)'); disc(c, x, y, R + 3, INK); disc(c, x, y, R, '#5a4a63');
    c.lineCap = 'butt'; c.lineWidth = R * 0.2; c.strokeStyle = hp > 0.5 ? '#6fd07c' : hp > 0.25 ? '#ffb703' : '#ff5d5d'; c.beginPath(); c.arc(x, y, R * 0.89, A0, A0 + A * hp); c.stroke();
    if (r.shield > 0) { c.lineWidth = R * 0.09; c.strokeStyle = '#d5dde6'; c.beginPath(); c.arc(x, y, R * 0.95, A0, A0 + A * Math.min(1, r.shield / 60)); c.stroke(); }
    disc(c, x, y, R * 0.77, INK); disc(c, x, y, R * 0.73, free ? '#c9f2ff' : CREAM);
    c.fillStyle = free ? '#7fdcff' : st < 0.2 ? '#ffb3a7' : '#a9dcea'; c.beginPath(); c.moveTo(x, y); c.arc(x, y, R * 0.7, A0, A0 + A * st); c.fill();
    c.lineWidth = Math.max(1, R * 0.03); c.strokeStyle = INK; for (let i = 0; i <= 10; i++) { const q = A0 + (A * i) / 10, k = i % 5 ? 0.61 : 0.55; c.beginPath(); c.moveTo(x + Math.cos(q) * R * 0.7, y + Math.sin(q) * R * 0.7); c.lineTo(x + Math.cos(q) * R * k, y + Math.sin(q) * R * k); c.stroke(); }
    const q = A0 + A * st + (r.jet ? Math.sin(this.t * 50) * 0.03 : 0); seg(c, [x - Math.cos(q) * R * 0.14, y - Math.sin(q) * R * 0.14, x + Math.cos(q) * R * 0.56, y + Math.sin(q) * R * 0.56], R * 0.075, '#d62828'); disc(c, x, y, R * 0.1, INK);
    inked(c, String(Math.max(0, Math.ceil(r.hp))), x, y + R * 0.45, R * 0.4, '#ffffff', 'center');
    let ix = x + R + 16; const tag = (s: string, col: string) => { card(c, ix - 11, y + R - 20, 22, 20, 6, col, 2); txt(c, s, ix, y + R - 9.5, 13, INK, 'center'); ix += 26; }; if (r.slow > 0) tag('❄', '#caf0f8'); if (r.burn > 0) tag('🌶', '#ff9a8a'); if (r.boost > 0) tag(String(Math.ceil(r.boost)), '#9fe8ff');
  }
  /** launcher, shots left, gadgets: bottom right */
  private arms(c: C, g: Game, r: Robot, u: number, sr: number, sb: number) {
    const h = r.slots[r.cur], o = r.slots[1 - r.cur], w = 218 * u, H = 82 * u, x = this.w - sr - w - 18 * u, y = this.h - sb - H - 18 * u;
    if (g.rules.batsOnly || !h) { card(c, x, y, w, H, 12 * u, CREAM, 3); inked(c, 'Bats only!', x + w / 2, y + H / 2, 26 * u, '#ffd43b', 'center', SHOUT, 400); return; }
    const L = LAUNCHERS[h.k], mag = magOf(h.k, h.tape);
    if (o) { c.save(); c.translate(x + w - 92 * u, y - 34 * u); card(c, 0, 0, 92 * u, 42 * u, 9 * u, shade(CREAM, -0.18), 2.6); c.translate(28 * u, 21 * u); c.scale(0.92 * u, 0.92 * u); this.gun(c, o.k, o.tape); c.restore(); inked(c, 'Q', x + w - 84 * u, y - 30 * u, 13 * u, '#ffffff', 'center'); }
    c.save(); c.translate(x + w / 2, y + H / 2); c.rotate(-0.015); card(c, -w / 2 + 3, -H / 2 + 5, w, H, 13 * u, 'rgba(20,8,30,.35)', 0); card(c, -w / 2, -H / 2, w, H, 13 * u, CREAM, 3.2); c.restore();
    c.save(); c.beginPath(); c.rect(x + 3, y + 3, 112 * u, H - 6); c.clip(); c.translate(x + 56 * u, y + 34 * u); c.fillStyle = mix(L.col, CREAM, 0.55); c.beginPath(); for (let i = 0; i < 9; i++) { const q = (i / 9) * 6.283; c.moveTo(0, 0); c.lineTo(Math.cos(q) * 120, Math.sin(q) * 120); c.lineTo(Math.cos(q + 0.35) * 120, Math.sin(q + 0.35) * 120); } c.fill(); c.scale(1.5 * u, 1.5 * u); c.translate(-L.len * 0.42, 0); this.gun(c, h.k, h.tape); c.restore();
    txt(c, L.name, x + 10 * u, y + H - 12 * u, 13 * u, INK); if (h.tape) txt(c, '+ ' + TAPES[h.tape].name, x + w - 10 * u, y + H - 12 * u, 12 * u, '#b5443a', 'right');
    if (r.reload > 0) inked(c, 'reload', x + w - 54 * u, y + 32 * u, 21 * u, '#7fdcff', 'right'); else inked(c, String(h.ammo), x + w - 56 * u, y + 32 * u, 38 * u, h.ammo <= mag * 0.25 ? '#ff5d5d' : '#ffffff', 'right'); txt(c, h.spare < 0 ? '∞' : '/ ' + h.spare, x + w - 50 * u, y + 34 * u, 17 * u, INK);
    const pw = 90 * u, q = r.reload > 0 ? 1 - r.reload / reloadTime(r, h) : h.ammo / mag; card(c, x + w - 100 * u, y + 52 * u, pw, 7 * u, 3 * u, INK, 0); card(c, x + w - 98.5 * u, y + 53.5 * u, Math.max(2, (pw - 3 * u) * q), 4 * u, 2 * u, r.reload > 0 ? '#7fdcff' : '#ffb703', 0);
    let gx = x + 21 * u; for (const k of GK) { const n = r.gad[k], on = r.last === k && n > 0; card(c, gx - 17 * u, y - 33 * u, 34 * u, 38 * u, 8 * u, on ? '#ffd43b' : shade(CREAM, n ? -0.1 : -0.42), 2.6); c.save(); c.translate(gx, y - 13 * u); c.scale(0.86 * u, 0.86 * u); c.globalAlpha = n ? 1 : 0.4; gadget(c, k, false); c.restore(); inked(c, String(n), gx + 12 * u, y - 27 * u, 13 * u, '#ffffff', 'center'); gx += 38 * u; }
  }
  private gun(c: C, k: LauncherK, tape: any) { put(c, this.ui.get(`g${k}${tape || ''}`, [-28, -30, 72, 24], (d) => launcher(d, k, tape))); }
  private thumbs(c: C, g: Game, r: Robot, ctl: Controls) {
    const P = pads(this.w, this.h, this.safe), h = r.slots[r.cur], o = r.slots[1 - r.cur];
    const stick = (p: { x: number; y: number; r: number }, s: { x0: number; y0: number; x: number; y: number } | null, left: boolean) => {
      const x = s ? s.x0 : p.x, y = s ? s.y0 : p.y, dx = s ? s.x - s.x0 : 0, dy = s ? s.y - s.y0 : 0, d = Math.hypot(dx, dy), k = Math.min(1, p.r / (d || 1)), hot = !left && d > p.r * 0.56;
      c.globalAlpha = s ? 0.62 : 0.4; disc(c, x, y, p.r, INK); c.lineWidth = 3; c.strokeStyle = hot ? '#ffd43b' : CREAM; c.beginPath(); c.arc(x, y, p.r, 0, 6.283); c.stroke(); if (!left) { c.lineWidth = 1.6; c.setLineDash([5, 6]); c.beginPath(); c.arc(x, y, p.r * 0.56, 0, 6.283); c.stroke(); c.setLineDash([]); }
      c.globalAlpha = s ? 0.95 : 0.66; if (left) { for (const [q, on] of [[-Math.PI / 2, dy < -p.r * 0.34], [0, dx > p.r * 0.2], [Math.PI, dx < -p.r * 0.2], [Math.PI / 2, dy > p.r * 0.62]] as [number, boolean][]) { c.save(); c.translate(x + Math.cos(q) * p.r * 0.76, y + Math.sin(q) * p.r * 0.76); c.rotate(q); c.fillStyle = on ? '#ffd43b' : CREAM; c.beginPath(); c.moveTo(7, 0); c.lineTo(-4, -6); c.lineTo(-4, 6); c.fill(); c.restore(); } }
      disc(c, x + dx * k, y + dy * k, p.r * 0.42, hot ? '#ffd43b' : CREAM, 3);
      if (!left && h && !g.rules.batsOnly) { const mag = magOf(h.k, h.tape), q = r.reload > 0 ? 1 - r.reload / reloadTime(r, h) : h.ammo / mag; c.lineWidth = 6; c.strokeStyle = r.reload > 0 ? '#7fdcff' : h.ammo <= mag * 0.25 ? '#ff5d5d' : '#ffb703'; c.beginPath(); c.arc(x, y, p.r + 6, -Math.PI / 2, -Math.PI / 2 + 6.283 * q); c.stroke(); txt(c, r.reload > 0 ? '…' : String(h.ammo), x + dx * k, y + dy * k + 1, p.r * 0.36, INK, 'center'); }
      c.globalAlpha = 1;
    };
    stick(P.l, ctl.left, true); stick(P.r, ctl.right, false);
    for (const b of P.btns) {
      if (b.id === 'pick') continue; if (b.id === 'gadget' && GK.filter((k) => r.gad[k] > 0).length < 2) continue; if (b.id === 'swap' && !o) continue; if (b.id === 'reload' && (!h || h.ammo >= magOf(h.k, h.tape) || h.spare === 0)) continue;
      const on = [...ctl.press.values()].includes(b.id), wait = b.id === 'dash' ? r.dashCd > 0 || (r.steam < 26 && r.boost <= 0) : b.id === 'bat' ? r.batCd > 0.1 : b.id === 'toss' ? !GK.some((k) => r.gad[k] > 0) : false;
      c.globalAlpha = wait ? 0.42 : 0.9; disc(c, b.x, b.y, b.r, on ? '#ffd43b' : CREAM, 3); c.save(); c.translate(b.x, b.y); const k = b.r / 25; c.scale(k, k);
      if (b.id === 'bat') { c.rotate(-0.8); c.translate(-20, 0); c.scale(0.86, 0.86); part(c, 'M-3 -2.300h15v4.600h-15z', '#3a86b8', { w: 2.2 }); part(c, 'M12 -3h6l4 -2.500h22q5 0 5 5.500q0 5.500 -5 5.500h-22l-4 -2.500h-6z', '#f0cd8f', { w: 2.6 }); }
      else if (b.id === 'toss') { const q = r.gad[r.last] > 0 ? r.last : GK.find((z) => r.gad[z] > 0) ?? 'sutli'; c.scale(1.3, 1.3); gadget(c, q, false); c.scale(0.77, 0.77); inked(c, String(r.gad[q]), 15, 15, 16, '#ffffff', 'center'); }
      else if (b.id === 'dash') { part(c, 'M-14 -5h13l12 -5v20l-12 -5h-13z', '#ff8c5a', { w: 2.4 }); seg(c, [-18, -4, -22, -4], 2.6, INK); seg(c, [-18, 4, -22, 4], 2.6, INK); }
      else if (b.id === 'swap' && o) { c.translate(-14, 0); c.scale(0.6, 0.6); this.gun(c, o.k, o.tape); }
      else if (b.id === 'reload') { c.lineWidth = 4; c.strokeStyle = INK; c.beginPath(); c.arc(0, 0, 11, -0.4, 4.6); c.stroke(); part(c, 'M4 -17l10 6l-10 6z', INK, { w: 0, k: 0 }); }
      else if (b.id === 'gadget') { const q = GK.filter((z) => r.gad[z] > 0 && z !== r.last)[0]; if (q) { c.scale(1.3, 1.3); gadget(c, q, false); } }
      else if (b.id === 'pause') { c.fillStyle = INK; c.fillRect(-9, -11, 6, 22); c.fillRect(3, -11, 6, 22); }
      c.restore(); c.globalAlpha = 1;
    }
  }
  private offer(c: C, g: Game, r: Robot, u: number, s: Shown, touch: boolean) {
    const q = g.crates.find((o) => o.id === r.near); if (!q) return; const dev = s.ctl?.device ?? 'mouse', cur = r.slots[r.cur], name = itemName(q.item), text = q.item.t === 'tape' ? `Swap your tape for ${TAPES[q.item.k].name}` : `Swap ${cur ? LAUNCHERS[cur.k].name : ''} for ${name}`, z = Math.max(12, 16 * u);
    if (touch) { const b = pads(this.w, this.h, this.safe).btns.find((o) => o.id === 'pick')!; disc(c, b.x, b.y, b.r + Math.sin(this.t * 8) * 2, '#ffd43b', 3); c.save(); c.translate(b.x, b.y); c.scale(0.62, 0.62); item(c, q.item); c.restore(); inked(c, name, b.x, b.y - b.r - 12, 13, '#ffffff', 'center'); return; }
    c.font = `800 ${z}px ${FONT}`; const k = KEY[dev].pick, w = c.measureText(text).width + 62 * u, x = this.w / 2 - w / 2, y = this.h * 0.72; card(c, x, y, w, 36 * u, 9 * u, CREAM, 3); card(c, x + 7 * u, y + 7 * u, 30 * u, 22 * u, 5 * u, INK, 0); txt(c, k, x + 22 * u, y + 18.5 * u, 14 * u, '#ffd43b', 'center'); txt(c, text, x + 46 * u, y + 19 * u, z, INK);
  }
  private fallen(c: C, g: Game, r: Robot, u: number) {
    const W = this.w, H = this.h, k = this.koBy, by = k && k.by >= 0 && k.by !== r.id ? g.crew[k.by] : null, out = g.rules.mode === 'siege' && r.dead > 60; c.fillStyle = 'rgba(20,8,30,.34)'; c.fillRect(0, 0, W, H);
    c.save(); c.translate(W / 2, H * 0.42); if (by) { c.save(); c.translate(0, -62 * u); c.scale(1.7 * u, 1.7 * u); face(c, by.look, by.paint, 'cross'); c.restore(); } shout(c, out ? 'Out of spares!' : by ? `${by.name} got you` : k?.how === 'train' ? 'Mind the train' : k?.how === 'beast' ? 'Scrapped!' : 'Oops!', Math.min(44 * u, W / 11), '#ef3f56'); if (k) inked(c, by ? `with ${howName(k.how)}` : out ? 'you are back after this wave' : '', 0, 40 * u, Math.max(12, 17 * u), CREAM, 'center'); if (!out) inked(c, `Back in ${Math.max(1, Math.ceil(r.dead))}`, 0, 70 * u, Math.max(13, 21 * u), '#ffffff', 'center'); c.restore();
  }
  private scores(c: C, g: Game, me: Robot | undefined, u: number, st: number) {
    const W = this.w, y = st + 10 * u, h = 40 * u, left = timeLeft(g), chip = (x: number, w: number, col: string, dark: boolean) => { card(c, x + 2, y + 4, w, h, 10 * u, 'rgba(20,8,30,.35)', 0); card(c, x, y, w, h, 10 * u, col, 3); void dark; };
    if (g.lesson) return;
    if (g.rules.mode === 'siege') { const s = `Wave ${Math.max(1, g.wave)}`, n = g.beasts.length + g.queue.length, w = 270 * u; chip(W / 2 - w / 2, w, CREAM, false); inked(c, s, W / 2 - 58 * u, y + h / 2 + 1, 21 * u, '#ffd43b', 'center'); txt(c, g.rest > 0 ? `next in ${Math.ceil(g.rest)}` : `${n} left`, W / 2 + 46 * u, y + h / 2 - 7 * u, 14 * u, INK, 'center'); txt(c, `${g.points} points · ${g.spares} spares`, W / 2 + 46 * u, y + h / 2 + 9 * u, 11 * u, '#7a4a5a', 'center'); return; }
    const time = left >= 0 ? clock(left) : '∞', tw = 84 * u; chip(W / 2 - tw / 2, tw, left >= 0 && left < 20 && Math.sin(this.t * 9) > 0 ? '#ff8f7a' : CREAM, false); txt(c, time, W / 2, y + h / 2 - (g.rules.target ? 6 * u : -1), 20 * u, INK, 'center'); if (g.rules.target) txt(c, `to ${g.rules.target}`, W / 2, y + h / 2 + 11 * u, 11 * u, '#7a4a5a', 'center');
    if (g.rules.teams) { for (const k of [0, 1]) { const w = 66 * u, x = k ? W / 2 + tw / 2 + 6 * u : W / 2 - tw / 2 - 6 * u - w; chip(x, w, TEAM[k].col, true); inked(c, String(g.team[k]), x + w / 2, y + h / 2 + 2, 26 * u, '#ffffff', 'center'); } return; }
    const list = g.crew.filter((r) => !r.gone && r.ai >= 0).sort((p, q) => q.score - p.score || p.id - q.id), rival = list.find((r) => r !== me), show = (r: Robot | undefined, x: number) => { if (!r) return; const w = 84 * u; chip(x, w, r === me ? '#ffd43b' : CREAM, false); c.save(); c.translate(x + 23 * u, y + h / 2 + 3 * u); c.scale(0.62 * u, 0.62 * u); put(c, this.ui.get(`f${r.look}/${r.paint}`, [-46, -44, 48, 30], (d) => face(d, r.look, r.paint))); c.restore(); inked(c, String(Math.floor(r.score)), x + 62 * u, y + h / 2 + 2, 24 * u, '#ffffff', 'center'); if (g.kite?.by === r.id) part(c, `M${x + w - 5} ${y - 7}l8 10l-8 10l-8 -10z`, '#ffc62e', { w: 2, k: 0 }); };
    show(me ?? list[0], W / 2 - tw / 2 - 90 * u); show(me ? rival : list[1], W / 2 + tw / 2 + 6 * u); if (me && list.length > 2) { const n = list.indexOf(me) + 1; inked(c, n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : n + 'th', W / 2 - tw / 2 - 48 * u, y + h + 11 * u, 13 * u, n === 1 ? '#ffd43b' : '#ffffff', 'center'); }
  }
  private seenBy(g: Game, me: Robot, o: { x: number; y: number }, fire: boolean) { const d = Math.hypot(o.x - me.x, o.y - me.y), R = 620 * (ROBOTS[me.look].trait.radar ?? 1); return (fire && d < 1500) || (d < R * 1.6 && (d < R * 0.8 || clear(g.w.f, me.x, me.y, o.x, o.y)) && !smoky(g, me.x, me.y, o.x, o.y)); }
  private minimap(c: C, g: Game, me: Robot | undefined, u: number, touch: boolean, st: number, sl: number) {
    if (!this.map || (touch && Math.min(this.w, this.h) < 330)) return; const { def } = g.w, thin = this.w < 620, w = (touch ? 118 : 168) * u, h = (w * def.h) / def.w, x = sl + (touch && !thin ? 104 * u + 12 : 16 * u), y = st + (thin ? (touch ? 112 : 66) * u : 14 * u), k = w / def.w;
    c.globalAlpha = 0.84; card(c, x - 4, y - 4, w + 8, h + 8, 8 * u, '#241a30', 2.6, CREAM); c.globalAlpha = 0.75; c.drawImage(this.map, x, y, w, h); c.globalAlpha = 1; const dot = (px: number, py: number, r: number, col: string) => disc(c, x + Math.max(3, Math.min(w - 3, px * k)), y + Math.max(3, Math.min(h - 3, py * k)), r * u, col, 1.4);
    for (const q of g.crates) if (q.item.t === 'launcher' && LAUNCHERS[q.item.k].tier === 2 && (!me || Math.hypot(q.x - me.x, q.y - me.y) < 900 || q.chute)) dot(q.x, q.y, 2.4, '#ffd43b');
    if (def.train) { const due = trainDue(def.train, g.t); if (due < 3.5 && Math.sin(this.t * 12) > 0) { c.fillStyle = '#ff3b3b'; c.fillRect(x, y + def.train.y * k, w, def.train.h * k); } }
    if (g.kite) dot(g.kite.x, g.kite.y, 4.4, '#ffc62e');
    for (const r of g.crew) { if (r.dead > 0 || r.gone || r === me || r.ai < 0) continue; const mate = !!me && !foes(g, me, r); if (!me || mate || this.seenBy(g, me, r, r.cool > 0)) dot(r.x, r.y, 3.3, r.team >= 0 && g.rules.teams ? TEAM[r.team].col : mate ? '#6fd07c' : '#ff5d5d'); }
    for (const b of g.beasts) dot(b.x, b.y, b.k === 'haathi' ? 6 : 2.6, '#ff5d5d'); if (me && me.dead <= 0) dot(me.x, me.y, 4, '#ffffff');
  }
  /** arrows at the edge: the kite, and the nearest rival when nobody is on screen */
  private pointers(c: C, g: Game, me: Robot | undefined, u: number) {
    if (!me || me.dead > 0 || g.phase !== 'play') return; const m = 46 * u, arrow = (x: number, y: number, col: string, draw?: () => void) => { const [sx, sy] = this.toScreen(x, y); if (sx > 10 && sx < this.w - 10 && sy > 10 && sy < this.h - 10) return; const [px, py] = this.toScreen(me.x, me.y), a = Math.atan2(sy - py, sx - px), X = Math.max(m, Math.min(this.w - m, sx)), Y = Math.max(m + 44 * u, Math.min(this.h - m - 60 * u, sy)); part2(c, X, Y, col, a); if (draw) { c.save(); c.translate(X - Math.cos(a) * 24, Y - Math.sin(a) * 24); draw(); c.restore(); } };
    if (g.kite && g.kite.by !== me.id) arrow(g.kite.x, g.kite.y, '#ffc62e', () => { c.scale(0.42 * u, 0.42 * u); kite(c, this.t); });
    const all = [...g.crew.filter((r) => r.dead <= 0 && foes(g, me, r)), ...g.beasts], on = all.some((r) => { const [x, y] = this.toScreen(r.x, r.y); return x > 0 && x < this.w && y > 0 && y < this.h; });
    if (!on && all.length && g.kite?.by !== me.id) { const r = all.reduce((p, q) => (Math.hypot(p.x - me.x, p.y - me.y) < Math.hypot(q.x - me.x, q.y - me.y) ? p : q)); c.globalAlpha = 0.8; arrow(r.x, r.y, '#ff6b6b'); c.globalAlpha = 1; }
  }
  private log(c: C, g: Game, dt: number, u: number, sr: number, st: number, touch: boolean) {
    this.feed = this.feed.filter((q) => (q.t += dt) < 5); let y = st + (touch ? 62 : 20) * u + 6; const x = this.w - sr - 14 * u, z = Math.max(11, 13.5 * u);
    if (this.h > this.w && this.w < 520) y += 86 * u;
    for (const q of this.feed) { const a = g.crew[q.a], b = g.crew[q.b]; if (!b) continue; c.globalAlpha = q.t > 4.4 ? (5 - q.t) / 0.6 : 1; c.font = `800 ${z}px ${FONT}`; const L = LAUNCHERS[q.how as LauncherK], bw = c.measureText(b.name).width, col = (r: Robot) => (r.team >= 0 && g.rules.teams ? TEAM[r.team].light : '#ffffff'); inked(c, b.name, x, y, z, col(b), 'right'); let ix = x - bw - 9 * u; if (L) { c.save(); c.translate(ix - 33 * u, y); c.scale(0.5 * u, 0.5 * u); this.gun(c, q.how as LauncherK, null); c.restore(); ix -= 54 * u; } else { const w = q.how === 'batted' ? 'SIX' : q.how === 'bat' ? 'BAT' : q.how === 'sutli' || q.how === 'anaar' ? 'BANG' : q.how === 'train' ? 'TRAIN' : q.how === 'dash' ? 'RAM' : '✕'; inked(c, w, ix, y, z * 0.92, '#ffd43b', 'right', SHOUT, 400); ix -= c.measureText(w).width + 8 * u; } if (a && a !== b) inked(c, a.name, ix, y, z, col(a), 'right'); y += z * 1.7; }
    c.globalAlpha = 1;
  }
  private cross(c: C, me: Robot | undefined, ctl: Controls, dt: number, u: number) {
    const x = ctl.mx, y = ctl.my, h = me?.slots[me.cur], wide = h ? 9 + LAUNCHERS[h.k].spread * 1.3 + (me ? this.look(me.id).kick * 5 : 0) : 10; this.hitT = Math.max(0, this.hitT - dt);
    for (const [w, col] of [[5, INK], [2.2, '#ffffff']] as [number, string][]) for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; seg(c, [x + Math.cos(a) * wide, y + Math.sin(a) * wide, x + Math.cos(a) * (wide + 8), y + Math.sin(a) * (wide + 8)], w, col); }
    disc(c, x, y, 2.2, '#ffffff', 1.6); if (me && h && me.reload > 0) { c.lineWidth = 6; c.strokeStyle = INK; c.beginPath(); c.arc(x, y, wide + 14, 0, 6.283); c.stroke(); c.lineWidth = 3.4; c.strokeStyle = '#7fdcff'; c.beginPath(); c.arc(x, y, wide + 14, -Math.PI / 2, -Math.PI / 2 + 6.283 * (1 - me.reload / reloadTime(me, h))); c.stroke(); }
    if (this.hitT > 0) for (const [w, col] of [[6, INK], [3, '#ff5d5d']] as [number, string][]) for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; seg(c, [x + Math.cos(a) * 7, y + Math.sin(a) * 7, x + Math.cos(a) * 15, y + Math.sin(a) * 15], w, col); } void u;
  }
  /** a rolling look at an arena for the menus */
  tour(g: Game, dt: number, k: number) { const { def } = g.w; this.cam.z = Math.max(this.zb * 0.82, this.w / def.w, this.h / (def.h + 140)); const hw = this.w / 2 / this.cam.z, hh = this.h / 2 / this.cam.z; this.cam.x = def.w / 2 + Math.sin(k * 0.09) * Math.max(0, def.w / 2 - hw); this.cam.y = Math.max(hh - 140, Math.min(def.h - hh, def.h * 0.55 + Math.sin(k * 0.13) * 200)); void dt; }
}
/** paint colours of a robot */
import { PAINTS } from './data';
const Pal = (r: Robot) => PAINTS[r.paint % PAINTS.length];
const part2 = (c: C, x: number, y: number, col: string, a: number) => { c.save(); c.translate(x, y); c.rotate(a); part(c, 'M13 0l-19 -11l5 11l-5 11z', col, { w: 2.8, k: 0 }); c.restore(); };
export { MODES, handOf };
