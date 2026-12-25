/** Jugaad Jets — the Workshop: ten short lessons on the rooftops, taught by Ustad. */
import { LAUNCHERS } from './data';
import { addRobot, revive, type Ev, type Game, type Robot } from './engine';
import { KEY, type Device } from './controls';

interface Step { say(k: Record<string, string>, a: number): string; mark?: [number, number]; begin?(g: Game, me: Robot): void; done(g: Game, me: Robot, evs: Ev[]): boolean }
const tin = (g: Game, x: number, y: number) => { const r = addRobot(g, { name: 'Tin', ai: -1, look: 0, paint: 9, team: -1 }); r.x = x; r.y = y; r.hp = 34; r.safe = 0; r.slots = [null, null]; };
const away = (g: Game) => { for (const r of g.crew) if (r.id !== 0) { r.gone = true; r.dead = 9999; } };
const at = (me: Robot, x: number, y: number) => Math.hypot(me.x - x, me.y - y) < 46;
/** knocked-out tins stay down */
const left = (g: Game) => { let n = 0; for (const r of g.crew) if (r.ai < 0 && !r.gone) { if (r.dead > 0) { r.gone = true; r.dead = 9999; } else n++; } return n; };
let n0 = 0;

export const STEPS: Step[] = [
  { say: (k) => `Run to the ring with ${k.move}.`, mark: [1702, 1414], done: (_g, me) => at(me, 1702, 1414) },
  { say: (k) => `Hold ${k.fly} to fly up to the ledge.\nThe dial shows your steam. It comes back when you stand.`, mark: [1650, 874], done: (_g, me) => at(me, 1650, 874) && me.ground },
  { say: (k) => `Press ${k.drop} to drop through a ledge.`, mark: [1660, 1154], done: (_g, me) => at(me, 1660, 1154) },
  { say: (k, a) => `Aim with ${k.aim}, shoot with ${k.fire}.\nThree tins to go: ${3 - a} down.`, begin: (g) => { tin(g, 1490, 1024); tin(g, 1700, 874); tin(g, 1580, 1414); }, done: (g) => { const n = left(g); g.lesson!.a = n; return n === 0; } },
  { say: (k) => `Tap ${k.dash}: a whistle of steam throws you the way you push.\nDo it twice.`, begin: (g) => { g.lesson!.a = 0; }, done: (g, me, evs) => { for (const e of evs) if (e.k === 'dash' && e.id === me.id) g.lesson!.a++; return g.lesson!.a >= 2; } },
  { say: (k, a) => `Marbles are coming! Swing your bat with ${k.bat} as they arrive.\nHit back: ${a} of 2`, begin: (g, me) => { g.lesson!.a = 0; me.safe = 999; n0 = g.t + 1.6; }, done: (g, me, evs) => { me.safe = 5; if (g.t > n0) { n0 = g.t + 1.7; const s = me.x > g.w.def.w / 2 ? -1 : 1, x = me.x + s * 460, y = me.y - 30, S = { id: ++g.ids, l: 'goti' as const, tape: null, x, y, vx: -s * 330, vy: -70, age: 1, life: 3, r: 7, dmg: 4, grav: 0.16, by: -3, team: -1, bounce: 0, hit: [], batted: false }; g.shots.push(S); g.ev.push({ k: 'shot', s: S }); } for (const e of evs) if (e.k === 'six' && e.id === me.id) g.lesson!.a++; if (g.lesson!.a >= 2) { me.safe = 0; return true; } return false; } },
  { say: (k) => `Throw a sutli bomb with ${k.toss}. It bounces first, then it bangs.\nBlow up the two tins.`, begin: (g, me) => { tin(g, me.x < 1580 ? 1690 : 1480, 1414); tin(g, me.x < 1580 ? 1730 : 1440, 1414); for (const r of g.crew) if (r.ai < 0 && !r.gone) r.hp = 60; me.gad.sutli = 4; }, done: (g, me) => { if (me.gad.sutli < 1 && !g.bombs.length) me.gad.sutli = 2; return left(g) === 0; } },
  { say: () => 'Walk over the crates. Launchers go into your hands,\nand tape sticks a gadget onto the one you hold.', begin: (g) => { const c = (x: number, item: any) => g.crates.push({ id: ++g.ids, x, y: 1380, vx: 0, vy: 0, item, spot: -1, life: 999, rest: false, chute: false }); c(1500, { t: 'launcher', k: 'stapler', tape: null }); c(1700, { t: 'tape', k: 'spring' }); }, done: (_g, me) => me.slots.some((h) => h && h.k !== 'goti') && me.slots.some((h) => !!h?.tape) },
  { say: (_k, a) => `Now a real one. Show it what you have learnt.\nKnock it out twice: ${a} of 2`, begin: (g, me) => { away(g); g.lesson!.a = 0; const r = addRobot(g, { name: 'Chintu', ai: 1, look: 5, paint: 1, team: -1 }); r.x = 2300; r.y = 1400; n0 = me.kos; }, done: (g, me) => { g.lesson!.a = me.kos - n0; return g.lesson!.a >= 2; } },
  { say: () => 'Shabash! That is all Ustad can teach you.\nThe rest you will learn from the others.', begin: (g) => { away(g); g.lesson!.t = 0; }, done: (g) => g.lesson!.t > 4 },
];

/** call once per tick; true when the workshop is over */
export function teach(g: Game, me: Robot, evs: Ev[], dt: number): boolean {
  const L = g.lesson!; if (L.n >= STEPS.length) return true;
  const s = STEPS[L.n]; if (L.t === 0 && L.mark === null) { L.mark = s.mark ? [s.mark[0], s.mark[1]] : null; s.begin?.(g, me); }
  L.t += dt; if (me.dead > 0) return false;
  // nobody should be stuck without shots here
  if (L.n >= 3) { const h = me.slots[me.cur]; if (h && h.spare === 0 && h.ammo < 3) h.spare = LAUNCHERS[h.k].mag; }
  if (s.done(g, me, evs)) { L.n++; L.t = 0; L.a = 0; L.mark = null; g.ev.push({ k: 'lesson', n: L.n }); if (L.n < STEPS.length) { const q = STEPS[L.n]; L.mark = q.mark ? [q.mark[0], q.mark[1]] : null; q.begin?.(g, me); L.t = 1e-6; } }
  return L.n >= STEPS.length;
}
export const lessonText = (g: Game, d: Device) => { const L = g.lesson; return L && L.n < STEPS.length ? STEPS[L.n].say(KEY[d], L.a) : ''; };
export { revive };
