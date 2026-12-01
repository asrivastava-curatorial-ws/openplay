/** Mutant City — rules and physics. A side-scrolling run-and-gun in the spirit of the early-90s
 *  shareware platformers: your gun never runs dry but fires slowly; rapid-fire rounds and plasma
 *  bolts are extra ammunition used up first; grenades and land mines are thrown with their own key
 *  (mines go first). Every level holds a hostage behind a laser gate: find the crystal shard of the
 *  gate's colour, free the hostage, take their keycard and reach the exit. Gold keys open lockers. */

export const T = 16;
export type Theme = 'street' | 'sewer' | 'lab' | 'bonus';
export type EK = 'slug' | 'roach' | 'hopper' | 'turret' | 'mech' | 'wasp' | 'boss';
export interface Ent { k: EK; x: number; y: number; w: number; h: number; vx: number; vy: number; hp: number; face: number; t: number; cool: number; ground: boolean; dead: boolean; flash: number }
export interface Shot { k: 'pistol' | 'rapid' | 'plasma' | 'enemy' | 'laser'; x: number; y: number; vx: number; vy: number; t: number; dmg: number; hit: Set<Ent>; lob?: boolean }
export interface Bomb { k: 'grenade' | 'mine'; x: number; y: number; vx: number; vy: number; t: number; armed: boolean }
export interface Item { k: string; x: number; y: number; taken: boolean; bob: number }
export interface Boom { x: number; y: number; t: number; r: number }

// ------------------------------------------------------------------ chunks: 24 x 15 tiles
// #  wall      =  platform (jump up through it)   ~  toxic slime   ^  spikes   B  crate (shoot it)
// L  locker (open with a gold key)   |  laser gate (colour set per level)   X  exit   C  checkpoint
// ?  item slot   $ * gems   P  start   H  hostage   s c h t m w  enemies   Q  boss   S  secret way out
const CH: Record<string, string[]> = {
  start: [
    '........................', '........................', '........................', '........................', '........................', '........................',
    '........................', '........................', '........................', '..................?.....', '................====....', '........................',
    '..P.........$.$.$.......', '########################', '########################'],
  st1: [
    '........................', '........................', '........................', '..........?.............', '........======..........', '........................',
    '...?...............?....', '.=====....===....=====..', '........................', '...........s............', '..........###...........', '...$$....#####....c.....',
    '.........#####..........', '########################', '########################'],
  st2: [
    '........................', '........................', '........................', '........................', '.............?..........', '...........=====........',
    '........................', '..L.....===.............', '=====..........?........', '..............====......', '.........c..............', '.....BB..===....BB..s...',
    '....BBBB.......BBBB.....', '########################', '########################'],
  st3: [
    '........................', '........................', '........................', '................?.......', '...............t........', '..............####......',
    '........................', '......?.....===.........', '.....====...............', '........................', '.........====...........', '..s.....................',
    '.....................$..', '########~~~~~###########', '########~~~~~###########'],
  st4: [
    '........................', '........................', '...........??...........', '.........######.........', '........................', '.....w..................',
    '....====........====....', '........................', '.........$....$.........', '.......==========.......', '...................c....', '...###..................',
    '...###.........###.L....', '########################', '########################'],
  sw1: [
    '########################', '........................', '........................', '.........?..............', '.......=====.......?....', '..................====..',
    '........................', '...====.....====........', '..............w.........', '........................', '..........====..........', '.....c..................',
    '....................s...', '####~~~~#####~~~~#######', '####~~~~#####~~~~#######'],
  sw2: [
    '########################', '........................', '...?..........?.........', '..====.......====.......', '........................', '..........w.............',
    '.......====.............', '..................L.....', '.........===....#####...', '.....s..................', '...######...............', '..............c.........',
    '........................', '##########~~~~##########', '##########~~~~##########'],
  sw3: [
    '########################', '........................', '.....................S..', '....?.............====..', '...====.......t.........', '.............###........',
    '....===.................', '.........?..........K...', '........===........===..', '........................', '.....h...===...BB.......', '...............BB.......',
    '........................', '########################', '########################'],
  sw4: [
    '########################', '........................', '................?.......', '..............=====.....', '........................', '...w.......====.........',
    '........................', '..?.....====............', '.====...........######..', '........................', '........===.........c...', '..........h.............',
    '........................', '####~~~~######~~~~######', '####~~~~######~~~~######'],
  lb1: [
    '########################', '........................', '........................', '.........?.........t....', '.......=====......###...', '........................',
    '...m......===...........', '..#####............===..', '...............?........', '.............=====......', '........................', '.......^^^..........m...',
    '......#####.............', '########################', '########################'],
  lb2: [
    '########################', '........................', '..?.....................', '.====.........t.........', '.............###........', '.......?................',
    '......====.........L....', '...................##...', '...===..................', '..........h.............', '.......#######..........', '......#########.........',
    '..................^^....', '########################', '########################'],
  lb3: [
    '########################', '........................', '...............?........', '.............=====......', '........................', '....w...................',
    '...====......===.....m..', '........................', '..........?.............', '.........====...........', '........................', '..^^.............^^.....',
    '..##.....m##.....##.....', '########################', '########################'],
  lb4: [
    '########################', '........................', '..................?.....', '................=====...', '.....t..................', '....###......===........',
    '........................', '..........?.............', '.........====....K......', '................===.....', '...m....................', '.............BB.........',
    '............BBBB....^^..', '########################', '########################'],
  gate: [
    '......##################', '......##################', '......##################', '......##################', '......##################', '......##################',
    '......##################', '......##################', '......##################', '..C...|.................', '......|.................', '......|.........$.......',
    '......|.........H.......', '########################', '########################'],
  exit: [
    '........................', '........................', '........................', '........................', '........................', '........................',
    '........................', '........................', '........................', '.................###....', '..........*......#.#....', '.................#.#....',
    '.................#X#....', '########################', '########################'],
  boss: [
    '########################', '........................', '........................', '........................', '........................', '...====..........====...',
    '........................', '........................', '.........======.........', '........................', '..N...................N.', '........................',
    '..C.............Q.....x.', '########################', '########################'],
  bonus: [
    '########################', '........................', '........................', '..$.$.$.$.$.$.$.$.$.$...', '..====================..', '........................',
    '..*.....*......*.....*..', '.====..====..====..====.', '........................', '..$.$.$.$.$.$.$.$.$.$...', '..===....===....===.....', '...c.......w........c...',
    '..P..........1.......X..', '########################', '########################'],
};
export interface LevelDef { name: string; theme: Theme; chunks: string[]; hint: string; gate: 'r' | 'g' | 'u'; secret?: boolean; boss?: boolean }
export const LEVELS: LevelDef[] = [
  { name: 'Downtown', theme: 'street', chunks: ['start', 'st1', 'st2', 'gate', 'st3', 'exit'], gate: 'r', hint: 'The slugs are slow but tough — and the gun turrets only care about grenades and plasma.' },
  { name: 'Apartment Block', theme: 'street', chunks: ['start', 'st2', 'st4', 'st1', 'gate', 'st3', 'st4', 'exit'], gate: 'u', hint: 'Wasps nest in these buildings. Watch for crates hiding goodies — shoot them open.' },
  { name: 'The Sewers', theme: 'sewer', chunks: ['start', 'sw1', 'sw3', 'sw2', 'gate', 'sw4', 'exit'], gate: 'g', hint: 'Hoppers leap at you from the dark. Never fall into the green slime.' },
  { name: 'Toxic Tunnels', theme: 'sewer', chunks: ['start', 'sw2', 'sw4', 'sw1', 'sw3', 'gate', 'sw2', 'exit'], gate: 'r', hint: 'They say Dr. Vish hid a stash of treasure in these tunnels — look high above the gun turret.' },
  { name: 'The Lab', theme: 'lab', chunks: ['start', 'lb1', 'lb2', 'lb3', 'gate', 'lb4', 'exit'], gate: 'u', hint: 'The mech guards are armoured: bullets bounce off them. Use plasma, grenades or mines.' },
  { name: 'Inner Sanctum', theme: 'lab', chunks: ['start', 'lb3', 'lb4', 'lb2', 'gate', 'lb1', 'exit'], gate: 'g', hint: 'Dr. Vish is in the next room inside his Skull Tank. Bring every grenade you have.' },
  { name: 'Dr. Vish', theme: 'lab', chunks: ['start', 'lb2', 'boss'], gate: 'r', boss: true, hint: '' },
];
export const SECRET: LevelDef = { name: 'Secret Stash', theme: 'bonus', chunks: ['bonus'], gate: 'r', secret: true, hint: '' };

/** lay out a level from its chunks and fill the item slots: the shard before the gate, a gold key for each locker, goodies elsewhere */
export function build(def: LevelDef, seed: number) {
  const rows = Array.from({ length: 15 }, (_, r) => def.chunks.map((c) => CH[c][r]).join('').split(''));
  let s = (seed >>> 0) || 1;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const w = rows[0].length, gateX = rows.flatMap((row, r) => row.map((ch, x) => (ch === '|' ? x : -1))).filter((x) => x >= 0)[0] ?? w;
  const slots: [number, number][] = [];
  rows.forEach((row, y) => row.forEach((ch, x) => { if (ch === '?') slots.push([x, y]); if (ch === '|') row[x] = def.gate.toUpperCase(); }));
  const lockers = rows.flat().filter((ch) => ch === 'L').length;
  const take = (pred: (x: number) => boolean) => { const i = slots.findIndex(([x]) => pred(x)); return i >= 0 ? slots.splice(i, 1)[0] : null; };
  if (gateX < w) { const before = slots.filter(([x]) => x < gateX); const pick = before[Math.floor(rnd() * before.length)]; if (pick) { slots.splice(slots.indexOf(pick), 1); rows[pick[1]][pick[0]] = def.gate; } }
  for (let k = 0; k < lockers; k++) { const p = take(() => true); if (p) rows[p[1]][p[0]] = 'K'; }
  const bag = ['$', '$', '$', '$', '*', '+', '+', 'A', 'A', 'Z', 'N', 'N', 'M', 'I'];
  for (const [x, y] of slots) rows[y][x] = bag[Math.floor(rnd() * bag.length)];
  return { w, h: rows.length, grid: rows };
}

// ------------------------------------------------------------------ the game state
export interface Hero { x: number; y: number; vx: number; vy: number; face: number; ground: boolean; hp: number; inv: number; cool: number; power: number; dead: number; jumpHeld: boolean; crouch: boolean }
export interface Game {
  level: number; def: LevelDef; grid: string[][]; w: number; h: number; hero: Hero; ents: Ent[]; shots: Shot[]; bombs: Bomb[]; items: Item[]; booms: Boom[];
  lives: number; score: number; rapid: number; plasma: number; grenades: number; mines: number; keys: number; card: boolean; shards: string[];
  check: [number, number]; msg: string; msgT: number; dialog: string; bombHeld: boolean; done: '' | 'exit' | 'secret' | 'dead'; t: number; events: string[]; killed: number; rescued: number; secretFrom: number;
  /** visual effects for the view: where things died, broke, sparked or were picked up */
  fx: { k: 'goo' | 'splinter' | 'spark' | 'sparkle' | 'blood'; x: number; y: number; c?: string }[];
}
const SOLID = new Set(['#', 'B', 'R', 'G', 'U']);
const ENEMY: Record<string, EK> = { s: 'slug', c: 'roach', h: 'hopper', t: 'turret', m: 'mech', w: 'wasp', Q: 'boss' };
const SIZE: Record<EK, [number, number, number]> = { slug: [14, 10, 3], roach: [14, 8, 1], hopper: [14, 12, 3], turret: [14, 14, 5], mech: [14, 24, 7], wasp: [14, 10, 2], boss: [56, 40, 40] };
export const ARMOURED = new Set<EK>(['turret', 'mech', 'boss']);
export const POINTS: Record<EK, number> = { slug: 100, roach: 50, hopper: 200, turret: 400, mech: 500, wasp: 150, boss: 10000 };

export function newGame(level = 0, carry?: Partial<Game>): Game {
  const def = level < 0 ? SECRET : LEVELS[level];
  const { w, h, grid } = build(def, 101 + Math.max(0, level) * 37);
  const g: Game = {
    level, def, grid, w, h, hero: { x: 0, y: 0, vx: 0, vy: 0, face: 1, ground: false, hp: 8, inv: 0, cool: 0, power: 0, dead: 0, jumpHeld: false, crouch: false }, ents: [], shots: [], bombs: [], items: [], booms: [],
    lives: 3, score: 0, rapid: 0, plasma: 0, grenades: 3, mines: 0, keys: 0, card: false, shards: [], check: [0, 0], msg: def.name, msgT: 2.5, dialog: '', bombHeld: false, done: '', t: 0, events: [], killed: 0, rescued: 0, secretFrom: 0, fx: [],
    ...(carry ? { lives: carry.lives, score: carry.score, grenades: Math.max(3, carry.grenades ?? 3), secretFrom: carry.secretFrom ?? 0 } : {}),
  };
  if (level === 0) { g.msg = 'Downtown · hold ↓ to crouch: low shots hit the slugs and roaches'; g.msgT = 5; }
  grid.forEach((row, y) => row.forEach((ch, x) => {
    const px = x * T, py = y * T;
    if (ch === 'P') { g.hero.x = px + 3; g.hero.y = py - 6; g.check = [g.hero.x, g.hero.y]; row[x] = '.'; }
    else if (ENEMY[ch]) { const k = ENEMY[ch], [ew, eh, hp] = SIZE[k]; g.ents.push({ k, x: px + (T - ew) / 2, y: py + T - eh, w: ew, h: eh, vx: 0, vy: 0, hp, face: -1, t: Math.random() * 2, cool: 1, ground: false, dead: false, flash: 0 }); row[x] = '.'; }
    else if ('$*+AZNMIK1rgu'.includes(ch) || ch === 'H') { g.items.push({ k: ch, x: px, y: py, taken: false, bob: Math.random() * 6 }); row[x] = '.'; }
  }));
  return g;
}
const cell = (g: Game, x: number, y: number) => (y < 0 ? '.' : x < 0 || x >= g.w || y >= g.h ? '#' : g.grid[y][x]);
export const solidAt = (g: Game, px: number, py: number) => SOLID.has(cell(g, Math.floor(px / T), Math.floor(py / T)));
function overlapsSolid(g: Game, x: number, y: number, w: number, h: number) {
  for (let ty = Math.floor(y / T); ty <= Math.floor((y + h - 0.01) / T); ty++) for (let tx = Math.floor(x / T); tx <= Math.floor((x + w - 0.01) / T); tx++) if (SOLID.has(cell(g, tx, ty))) return true;
  return false;
}
/** move a box through the map; one-way platforms only stop it from above */
function move(g: Game, o: { x: number; y: number; vx: number; vy: number; ground?: boolean }, w: number, h: number, dt: number) {
  let hitX = false;
  o.x += o.vx * dt;
  if (overlapsSolid(g, o.x, o.y, w, h)) { o.x = o.vx > 0 ? Math.floor((o.x + w) / T) * T - w - 0.01 : Math.floor(o.x / T + 1) * T + 0.01; hitX = true; o.vx = 0; }
  const prevBottom = o.y + h;
  o.y += o.vy * dt;
  o.ground = false;
  if (overlapsSolid(g, o.x, o.y, w, h)) {
    if (o.vy > 0) { o.y = Math.floor((o.y + h) / T) * T - h - 0.01; o.ground = true; } else o.y = Math.floor(o.y / T + 1) * T + 0.01;
    o.vy = 0;
  } else if (o.vy >= 0) {
    // one-way platforms
    const ty = Math.floor((o.y + h) / T);
    if (Math.floor(prevBottom / T) < ty || prevBottom <= ty * T + 0.5) for (let tx = Math.floor(o.x / T); tx <= Math.floor((o.x + w - 0.01) / T); tx++) if (cell(g, tx, ty) === '=' && prevBottom <= ty * T + 1) { o.y = ty * T - h - 0.01; o.vy = 0; o.ground = true; break; }
  }
  return hitX;
}
export const HERO_W = 10, HERO_H = 22, CROUCH_H = 10;
/** the agent's height: crouching halves it, so low shots hit small mutants and high fire flies over */
export const heroH = (p: Hero) => (p.crouch ? CROUCH_H : HERO_H);
const G = 800, JUMP = 300, RUN = 115;
const hits = (a: { x: number; y: number }, aw: number, ah: number, b: { x: number; y: number; w: number; h: number }) => a.x < b.x + b.w && a.x + aw > b.x && a.y < b.y + b.h && a.y + ah > b.y;
const say = (g: Game, m: string, t = 2.2) => { g.msg = m; g.msgT = t; };

function hurt(g: Game, n = 1) {
  const p = g.hero;
  if (p.inv > 0 || p.power > 0 || p.dead) return;
  p.hp -= n; p.inv = 1.1; g.events.push('hurt'); g.fx.push({ k: 'blood', x: p.x + HERO_W / 2, y: p.y + 8 });
  if (p.hp <= 0) { p.dead = 1.6; g.events.push('die'); }
}
function damage(g: Game, e: Ent, n: number, kind: 'bullet' | 'plasma' | 'blast') {
  if (e.dead) return;
  if (ARMOURED.has(e.k) && kind === 'bullet') { e.flash = 0.05; g.events.push('ping'); g.fx.push({ k: 'spark', x: e.x + e.w / 2, y: e.y + e.h / 2 }); return; }
  e.hp -= n; e.flash = 0.12;
  if (e.hp <= 0) { e.dead = true; g.score += POINTS[e.k]; g.killed++; g.fx.push({ k: ARMOURED.has(e.k) ? 'spark' : 'goo', x: e.x + e.w / 2, y: e.y + e.h / 2, c: e.k }); g.events.push(e.k === 'boss' ? 'bossDie' : 'kill'); g.booms.push({ x: e.x + e.w / 2, y: e.y + e.h / 2, t: 0.4, r: e.k === 'boss' ? 60 : 14 });
    if (e.k === 'boss') { g.grid.forEach((row) => row.forEach((ch, x) => { if (ch === 'x') row[x] = 'X'; })); say(g, 'The Skull Tank is destroyed! The exit is open.', 4); }
  } else g.events.push('hit');
}
function explode(g: Game, x: number, y: number) {
  g.booms.push({ x, y, t: 0.45, r: 28 }); g.events.push('boom');
  for (const e of g.ents) if (!e.dead && Math.hypot(e.x + e.w / 2 - x, e.y + e.h / 2 - y) < 30 + Math.max(e.w, e.h) / 2) damage(g, e, e.k === 'boss' ? 4 : 6, 'blast');
  // blasts also break crates
  for (let ty = Math.floor((y - 24) / T); ty <= Math.floor((y + 24) / T); ty++) for (let tx = Math.floor((x - 24) / T); tx <= Math.floor((x + 24) / T); tx++) if (cell(g, tx, ty) === 'B') breakCrate(g, tx, ty);
}
function breakCrate(g: Game, tx: number, ty: number) {
  g.grid[ty][tx] = '.'; g.events.push('crate'); g.score += 10; g.fx.push({ k: 'splinter', x: tx * T + 8, y: ty * T + 8 });
  if ((tx * 7 + ty * 13) % 3 === 0) g.items.push({ k: ['$', '+', 'A', 'N', '*'][(tx + ty) % 5], x: tx * T, y: ty * T, taken: false, bob: 0 });
}
const ITEM_TEXT: Record<string, string> = { A: 'Rapid fire! +40 rounds', Z: 'Plasma bolts! +8', N: 'Grenades +3', M: 'Land mines +3', I: 'Invincible for 10 seconds!', '1': 'Extra life!', K: 'A gold key', '+': 'First-aid kit', r: 'The red crystal shard', g: 'The green crystal shard', u: 'The blue crystal shard' };
function pickup(g: Game, it: Item) {
  const p = g.hero;
  if (it.k === 'H') {
    it.taken = true; g.card = true; g.rescued++; g.score += 2000; g.events.push('rescue');
    g.dialog = `"Thank you, Agent! Here's my keycard — it opens the exit."${g.def.hint ? `\n\n"${g.def.hint}"` : ''}`;
    return;
  }
  it.taken = true; g.events.push('pick'); g.fx.push({ k: 'sparkle', x: it.x + 8, y: it.y + 8, c: it.k });
  switch (it.k) {
    case '$': g.score += 100; return;
    case '*': g.score += 500; return;
    case '+': p.hp = Math.min(8, p.hp + 4); break;
    case 'A': g.rapid += 40; break;
    case 'Z': g.plasma += 8; break;
    case 'N': g.grenades += 3; break;
    case 'M': g.mines += 3; break;
    case 'I': p.power = 10; break;
    case '1': g.lives++; break;
    case 'K': g.keys++; break;
    case 'r': case 'g': case 'u': g.shards.push(it.k); g.events.push('shard'); break;
  }
  say(g, ITEM_TEXT[it.k] ?? '');
}
function openLocker(g: Game, tx: number, ty: number) {
  if (g.keys <= 0) { if (g.msgT <= 0) say(g, 'This locker needs a gold key', 1.4); return; }
  g.keys--; g.grid[ty][tx] = 'l'; g.events.push('locker');
  const prize = ['*', '*', '1', 'Z', 'N', 'M', '+'][(tx + ty * 3) % 7];
  g.items.push({ k: prize, x: tx * T, y: (ty - 1) * T, taken: false, bob: 0 });
  say(g, 'The locker opens', 1.4);
}
function tryGate(g: Game, tx: number, ty: number) {
  const ch = cell(g, tx, ty), col = ch.toLowerCase();
  if (!g.shards.includes(col)) { if (g.msgT <= 0) say(g, `A ${{ r: 'red', g: 'green', u: 'blue' }[col]} laser gate — find the shard of the same colour`, 2); return; }
  for (let y = 0; y < g.h; y++) if (g.grid[y][tx] === ch) g.grid[y][tx] = '.';
  g.events.push('gate'); say(g, 'The laser gate shuts down');
}

/** advance the game by dt (at most 1/60 s); input from the keyboard or the touch pad */
export function step(g: Game, dt: number, inp: { left: boolean; right: boolean; jump: boolean; fire: boolean; bomb: boolean; down?: boolean }) {
  if (g.done || g.dialog) return;
  g.t += dt; g.msgT -= dt;
  const p = g.hero;
  if (p.dead) {
    p.dead -= dt;
    if (p.dead <= 0) {
      g.lives--;
      if (g.lives <= 0) { g.done = 'dead'; g.events.push('over'); return; }
      Object.assign(p, { x: g.check[0], y: g.check[1], vx: 0, vy: 0, hp: 8, inv: 2, dead: 0, crouch: false });
      g.shots = []; say(g, `${g.lives} ${g.lives === 1 ? 'life' : 'lives'} left`);
    }
    return;
  }
  p.inv = Math.max(0, p.inv - dt); p.power = Math.max(0, p.power - dt); p.cool -= dt;
  // crouching: only on the ground. You stay where you are (you can still turn round) and fire low;
  // you stand up again as soon as Down is let go and there is room over your head
  const DH = HERO_H - CROUCH_H, wantCrouch = !!inp.down && p.ground && !(inp.jump && !p.jumpHeld);
  if (wantCrouch && !p.crouch) { p.crouch = true; p.y += DH; }
  else if (!wantCrouch && p.crouch && !overlapsSolid(g, p.x, p.y - DH, HERO_W, HERO_H)) { p.crouch = false; p.y -= DH; }
  // running and jumping
  const want = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
  if (want) p.face = want;
  p.vx += ((p.crouch ? 0 : want * RUN) - p.vx) * Math.min(1, dt * (p.ground ? 14 : 7));
  if (inp.jump && p.ground && !p.jumpHeld && !p.crouch) { p.vy = -JUMP; g.events.push('jump'); }
  if (!inp.jump && p.vy < -120) p.vy = -120;
  p.jumpHeld = inp.jump;
  p.vy = Math.min(420, p.vy + G * dt);
  move(g, p, HERO_W, heroH(p), dt);
  if (p.crouch && !p.ground && !overlapsSolid(g, p.x, p.y - DH, HERO_W, HERO_H)) { p.crouch = false; p.y -= DH; }
  const H = heroH(p);
  if (p.y > g.h * T + 40) { p.hp = 0; p.dead = 1.2; g.events.push('die'); return; }
  // shooting: plasma, then rapid rounds, then the trusty pistol
  if (inp.fire && p.cool <= 0) {
    const kind = g.plasma > 0 ? 'plasma' : g.rapid > 0 ? 'rapid' : 'pistol';
    if (kind === 'plasma') g.plasma--; else if (kind === 'rapid') g.rapid--;
    const sp = kind === 'plasma' ? 300 : 340;
    g.shots.push({ k: kind, x: p.x + (p.face > 0 ? HERO_W : -6), y: p.y + (p.crouch ? 4 : 9), vx: p.face * sp, vy: 0, t: 0.9, dmg: kind === 'plasma' ? 3 : 1, hit: new Set() });
    p.cool = kind === 'plasma' ? 0.32 : kind === 'rapid' ? 0.085 : 0.3;
    g.events.push(kind === 'plasma' ? 'plasma' : 'shoot');
  }
  if (inp.bomb && !g.bombHeld) {
    if (g.mines > 0 && p.ground) { g.mines--; g.bombs.push({ k: 'mine', x: p.x + HERO_W / 2 - 4, y: p.y + H - 4, vx: 0, vy: 0, t: 0, armed: false }); g.events.push('mine'); }
    // a crouching throw rolls the grenade low along the floor
    else if (g.grenades > 0) { g.grenades--; g.bombs.push({ k: 'grenade', x: p.x + HERO_W / 2, y: p.y + (p.crouch ? 1 : 4), vx: p.face * (p.crouch ? 150 : 170) + p.vx * 0.3, vy: p.crouch ? -60 : -190, t: 1.1, armed: true }); g.events.push('throw'); }
  }
  g.bombHeld = inp.bomb;
  // touching the map: hazards, lockers, gates, the exit
  const cx0 = Math.floor(p.x / T), cx1 = Math.floor((p.x + HERO_W) / T), cy0 = Math.floor(p.y / T), cy1 = Math.floor((p.y + H) / T);
  for (let ty = cy0; ty <= cy1; ty++) for (let tx = cx0 - 1; tx <= cx1 + 1; tx++) {
    const ch = cell(g, tx, ty), inside = tx >= cx0 && tx <= cx1;
    if (inside && (ch === '~' || ch === '^') && p.y + H > ty * T + (ch === '^' ? 8 : 4)) { hurt(g); if (!p.dead) p.vy = -180; }
    if (inside && ch === 'L') openLocker(g, tx, ty);
    if ((ch === 'R' || ch === 'G' || ch === 'U') && Math.abs(p.x + HERO_W / 2 - (tx * T + T / 2)) < T) tryGate(g, tx, ty);
    if (inside && ch === 'C') { g.check = [tx * T + 3, ty * T - 6]; }
    if (inside && ch === 'X') {
      if (g.def.secret || g.card || g.def.boss) { g.done = 'exit'; g.events.push('exit'); return; }
      if (g.msgT <= 0) say(g, 'The exit is locked — rescue the hostage to get the keycard', 2);
    }
    if (inside && ch === 'S') { g.done = 'secret'; g.events.push('secret'); return; }
  }
  for (const it of g.items) if (!it.taken && hits(p, HERO_W, H, { x: it.x + 2, y: it.y + 2, w: 12, h: 12 + (it.k === 'H' ? 12 : 0) })) pickup(g, it);
  // shots
  for (const s of g.shots) {
    s.x += s.vx * dt; s.y += s.vy * dt; s.t -= dt;
    const tx = Math.floor(s.x / T), ty = Math.floor(s.y / T), ch = cell(g, tx, ty);
    if (s.k !== 'enemy' && s.k !== 'laser' && ch === 'B') { breakCrate(g, tx, ty); s.t = 0; continue; }
    if (SOLID.has(ch)) { s.t = 0; continue; }
    if (s.k === 'enemy' || s.k === 'laser') { if (hits(s, 4, 4, { x: p.x, y: p.y, w: HERO_W, h: heroH(p) })) { hurt(g, s.k === 'laser' ? 2 : 1); s.t = 0; } continue; }
    for (const e of g.ents) if (!e.dead && !s.hit.has(e) && hits(s, 6, 3, e)) {
      damage(g, e, s.dmg, s.k === 'plasma' ? 'plasma' : 'bullet'); s.hit.add(e);
      if (s.k !== 'plasma') { s.t = 0; break; }
    }
  }
  g.shots = g.shots.filter((s) => s.t > 0);
  // grenades bounce and blow; mines wait for a mutant to step on them
  for (const b of g.bombs) {
    if (b.k === 'grenade') {
      b.vy = Math.min(400, b.vy + G * dt);
      const o = { x: b.x, y: b.y, vx: b.vx, vy: b.vy, ground: false };
      const vy0 = b.vy;
      if (move(g, o, 6, 6, dt)) o.vx = -b.vx * 0.5;
      if (o.ground) { o.vy = -Math.abs(vy0) * 0.45; o.vx *= 0.7; }
      Object.assign(b, { x: o.x, y: o.y, vx: o.vx, vy: o.vy });
      b.t -= dt;
      if (b.t <= 0 || g.ents.some((e) => !e.dead && hits(b, 6, 6, e))) { explode(g, b.x + 3, b.y + 3); b.t = -9; }
    } else {
      b.t += dt;
      if (b.t > 0.8) b.armed = true;
      if (b.armed && g.ents.some((e) => !e.dead && hits(b, 8, 4, e))) { explode(g, b.x + 4, b.y); b.t = -9; }
    }
  }
  g.bombs = g.bombs.filter((b) => b.t > -9);
  // mutants
  const near = (e: Ent, d: number) => Math.abs(e.x - p.x) < d && Math.abs(e.y - p.y) < 90;
  for (const e of g.ents) {
    if (e.dead) continue;
    e.t += dt; e.cool -= dt; e.flash = Math.max(0, e.flash - dt);
    const towards = Math.sign(p.x - e.x) || 1;
    switch (e.k) {
      case 'slug': case 'roach': case 'mech': {
        const sp = e.k === 'slug' ? 18 : e.k === 'roach' ? 62 : 26;
        if (!e.vx) e.vx = -sp;
        // turn round at walls and ledges
        const ahead = e.vx > 0 ? e.x + e.w + 1 : e.x - 1;
        if (solidAt(g, ahead, e.y + e.h - 2) || (!solidAt(g, ahead, e.y + e.h + 2) && cell(g, Math.floor(ahead / T), Math.floor((e.y + e.h + 2) / T)) !== '=')) e.vx = -e.vx;
        e.face = Math.sign(e.vx);
        if (e.k === 'mech' && near(e, 150) && e.cool <= 0) { e.face = towards; e.cool = 1.4; g.shots.push({ k: 'enemy', x: e.x + e.w / 2, y: e.y + 9, vx: towards * 170, vy: 0, t: 1.4, dmg: 1, hit: new Set() }); g.events.push('eshoot'); }
        e.vy = Math.min(400, e.vy + G * dt);
        move(g, e, e.w, e.h, dt);
        break;
      }
      case 'hopper': {
        e.vy = Math.min(400, e.vy + G * dt);
        if (e.ground) { e.vx = 0; if (e.cool <= 0 && near(e, 170)) { e.vy = -250; e.vx = towards * 75; e.face = towards; e.cool = 1.2 + (e.t % 0.7); g.events.push('hop'); } }
        move(g, e, e.w, e.h, dt);
        break;
      }
      case 'wasp': {
        const tx = near(e, 200) ? p.x : e.x + Math.sin(e.t) * 30, ty = near(e, 200) ? p.y : e.y;
        e.vx += (Math.sign(tx - e.x) * 55 - e.vx) * dt * 2; e.vy = Math.sin(e.t * 3) * 40 + Math.sign(ty - e.y) * 20;
        const ox = e.x, oy = e.y;
        e.x += e.vx * dt; if (overlapsSolid(g, e.x, e.y, e.w, e.h)) { e.x = ox; e.vx = -e.vx; }
        e.y += e.vy * dt; if (overlapsSolid(g, e.x, e.y, e.w, e.h)) e.y = oy;
        e.face = Math.sign(e.vx) || 1;
        break;
      }
      case 'turret':
        e.face = towards;
        if (near(e, 180) && e.cool <= 0) { e.cool = 1.7; const dx = p.x + 5 - (e.x + e.w / 2), dy = p.y + heroH(p) / 2 - (e.y + 6), d = Math.hypot(dx, dy) || 1; g.shots.push({ k: 'enemy', x: e.x + e.w / 2, y: e.y + 6, vx: (dx / d) * 150, vy: (dy / d) * 150, t: 1.8, dmg: 1, hit: new Set() }); g.events.push('eshoot'); }
        break;
      case 'boss': {
        // the Skull Tank: rolls to and fro, lobs grenades and fires a laser along the floor
        if (!e.vx) e.vx = -30;
        if (solidAt(g, e.vx > 0 ? e.x + e.w + 2 : e.x - 2, e.y + e.h - 4) || e.x < 4 * T || e.x > g.w * T - 4 * T) e.vx = -e.vx;
        e.face = towards;
        e.vy = Math.min(400, e.vy + G * dt);
        move(g, e, e.w, e.h, dt);
        if (e.cool <= 0) {
          e.cool = e.hp < 15 ? 1.1 : 1.6;
          if (((e.t * 10) | 0) % 2) g.shots.push({ k: 'laser', x: e.x + (towards > 0 ? e.w : 0), y: e.y + e.h - 10, vx: towards * 220, vy: 0, t: 2, dmg: 2, hit: new Set() });
          else g.shots.push({ k: 'enemy', x: e.x + e.w / 2, y: e.y, vx: towards * (60 + Math.abs(p.x - e.x) * 0.6), vy: -230, t: 2.2, dmg: 1, hit: new Set(), lob: true });
          g.events.push('eshoot');
        }
        break;
      }
    }
    if (hits(p, HERO_W, heroH(p), e)) hurt(g, e.k === 'boss' ? 2 : 1);
  }
  // enemy shells fall
  for (const s of g.shots) if (s.lob) s.vy += G * 0.6 * dt;
  for (const b of g.booms) b.t -= dt;
  g.booms = g.booms.filter((b) => b.t > 0);
}
/** the score bonus at the end of a level */
export const levelBonus = (g: Game) => g.hero.hp * 100 + g.rescued * 1000 + (g.ents.every((e) => e.dead) ? 2000 : 0);
