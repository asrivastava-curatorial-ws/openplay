/** Waymark — the run itself: moving through the terrain at the speed the ground allows, punching the
 *  controls in order, the splits, your GPS track, and a field of rival runners whose times come from the
 *  fastest route on each leg plus their own mistakes. */
import { AREAS, WORLD, area, blockedAt, fastest, router, speedAt, type Area, type Course } from './terrain';

export interface Input { fwd: number; turn: number; walk: boolean }
export interface Run {
  A: Area; ai: number; ci: number; course: Course; diff: number; seed: number;
  x: number; y: number; yaw: number; v: number; phase: number; t: number; readyT: number;
  state: 'ready' | 'run' | 'done'; next: number; splits: number[]; track: [number, number][]; trackT: number; dist: number;
  events: string[]; msgs: { text: string; t: number }[]; wrongT: number;
}
export const PUNCH = 3.4, FINISH = 7;

export function newRun(ai: number, ci: number, diff: number, seed: number): Run {
  const A = area(AREAS[ai]), course = A.courses[Math.min(ci, A.courses.length - 1)];
  return {
    A, ai, ci, course, diff, seed, x: course.start[0], y: course.start[1], yaw: -Math.PI / 2, v: 0, phase: 0, t: 0, readyT: 3,
    state: 'ready', next: 0, splits: [], track: [[course.start[0], course.start[1]]], trackT: 0, dist: 0, events: [], msgs: [], wrongT: 0,
  };
}
function say(r: Run, text: string) { r.msgs.push({ text, t: r.t + r.readyT * 0 }); if (r.msgs.length > 4) r.msgs.shift(); }

export function step(r: Run, dt: number, inp: Input) {
  if (r.state === 'ready') {
    r.readyT -= dt;
    r.yaw += inp.turn * 2.3 * dt;
    if (r.readyT <= 0) { r.state = 'run'; r.events.push('go'); say(r, 'GO! Find control 1'); }
    return;
  }
  if (r.state === 'done') { r.v *= Math.max(0, 1 - dt * 3); return; }
  r.t += dt;
  r.yaw += inp.turn * 2.3 * dt;
  const dx = Math.cos(r.yaw), dy = Math.sin(r.yaw);
  let vt = 0;
  if (inp.fwd > 0) vt = speedAt(r.A, r.x, r.y, dx, dy) * Math.min(1, inp.fwd) * (inp.walk ? 0.4 : 1);
  else if (inp.fwd < 0) vt = -1.3;
  r.v += Math.max(-7 * dt, Math.min(5 * dt, vt - r.v));
  let nx = r.x + dx * r.v * dt, ny = r.y + dy * r.v * dt;
  if (blockedAt(r.A, nx, ny)) {
    if (!blockedAt(r.A, nx, r.y)) ny = r.y;
    else if (!blockedAt(r.A, r.x, ny)) nx = r.x;
    else { nx = r.x; ny = r.y; r.v *= 0.3; }
  }
  nx = Math.max(3, Math.min(WORLD - 3, nx)); ny = Math.max(3, Math.min(WORLD - 3, ny));
  r.dist += Math.hypot(nx - r.x, ny - r.y);
  r.x = nx; r.y = ny;
  const ph = r.phase;
  r.phase += Math.abs(r.v) * dt * 1.9;
  if (Math.floor(ph / Math.PI) !== Math.floor(r.phase / Math.PI)) r.events.push('step');
  r.trackT += dt;
  if (r.trackT >= 1) { r.trackT = 0; r.track.push([r.x, r.y]); }
  // punching
  const c = r.course;
  if (r.next < c.controls.length) {
    const q = c.controls[r.next];
    if (Math.hypot(q.x - r.x, q.y - r.y) < PUNCH) {
      r.splits.push(r.t); r.next++; r.events.push('punch');
      say(r, r.next < c.controls.length ? `Control ${r.next} ✓ (${q.code}) — on to ${r.next + 1}` : `Control ${r.next} ✓ (${q.code}) — now the finish`);
    } else {
      r.wrongT -= dt;
      for (let k = 0; k < c.controls.length; k++) {
        if (k === r.next) continue;
        const o = c.controls[k];
        if (Math.hypot(o.x - r.x, o.y - r.y) < PUNCH && r.wrongT <= 0) { r.wrongT = 3; r.events.push('wrong'); say(r, k < r.next ? `Already punched ${o.code}` : `Wrong control — ${o.code} is number ${k + 1}, you need ${q.code}`); }
      }
    }
  } else if (Math.hypot(c.finish[0] - r.x, c.finish[1] - r.y) < FINISH) {
    r.splits.push(r.t); r.state = 'done'; r.events.push('finish'); say(r, `Finish! ${fmt(r.t)}`); r.track.push([r.x, r.y]);
  }
}

export interface Rival { name: string; club: string; legs: number[]; total: number }
const RIVALS: [string, string, number][] = [['Ananya Rao', 'Nilgiri OC', 1.1], ['Vikram Thapa', 'Doon Orienteers', 1.16], ['Fatima Sheikh', 'Pune Pathfinders', 1.24], ['Joseph Mathew', 'Kerala O', 1.33], ['Lhamo Dolkar', 'Kasauli Runners', 1.45], ['Arjun Iyer', 'Bengaluru OC', 1.62]];
/** the fastest route on every leg, and the field's split times from it */
export function results(r: Run) {
  const rt = router(r.A), c = r.course, pts: [number, number][] = [c.start, ...c.controls.map((q) => [q.x, q.y] as [number, number]), c.finish];
  const best = pts.slice(1).map((p, k) => fastest(rt, pts[k][0], pts[k][1], p[0], p[1]));
  let s = (r.seed * 2654435761) >>> 0;
  const f = () => { s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; return s / 4294967296; };
  const rivals: Rival[] = RIVALS.map(([name, club, k]) => {
    const legs = best.map((b) => { const mistake = f() < 0.1 * k ? 20 + f() * 70 * k : 0; return Math.round(b.time * k * (0.93 + f() * 0.16) + mistake); });
    return { name, club, legs, total: legs.reduce((a, b) => a + b, 0) };
  });
  const mine = r.splits.map((t, k) => Math.round(t - (k ? r.splits[k - 1] : 0)));
  return { best, rivals, mine, par: best.reduce((a, b) => a + b.time, 0) };
}
export function fmt(s: number) { const m = Math.floor(s / 60), ss = Math.floor(s % 60); return `${m}:${String(ss).padStart(2, '0')}`; }
