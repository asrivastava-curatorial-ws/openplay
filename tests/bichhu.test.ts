import { describe, expect, it } from 'vitest';
import { STAGES } from '../src/games/bichhu/stages';
import { newGame, step, trigger, reload, probe, chest, headOf, hitParts, hostile, accuracy, type Actor, type Game, type Ray, type Spawn, type V3, type Stage, rayBox } from '../src/games/bichhu/game';
import type { StageDef } from '../src/games/bichhu/world';

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const VFOV = 50, ASPECT = 1.25;

/** a figure standing (or crouching) where a spawn ends up, facing the camera */
function figure(sp: Spawn, cam: V3, crouch = 0): Actor {
  const [x, y, z] = sp.at;
  return { id: 0, k: sp.k, v: 0, x, y, z, face: Math.atan2(cam[0] - x, cam[2] - z), hp: 1, max: 1, st: 'aim', t: 0, ring: 0, wait: 1, shots: 1, from: sp.at, to: sp.at, how: sp.how ?? 'pop', anim: 0, crouch, flinch: 0, spot: 0, armed: sp.k !== 'civ', deadT: 0, fall: 1, hostage: false, moving: 0, cycles: 0, fade: 0, fired: 0, boomed: false };
}
/** is a point clear of every cover box (and of the props, which count as blockers here) from the camera? */
let blocker = '';
function clear(st: Stage, cam: V3, p: V3, props = true) {
  const d = sub(p, cam), len = Math.hypot(...d), ray: Ray = { o: cam, d: norm(d) };
  for (let i = 0; i < st.covers.length; i++) { const c = st.covers[i]; if (rayBox(ray, c.min, c.max) < len - 0.05) { blocker = ((st as StageDef).tags?.[i] ?? '?') + ` [${c.min.map((x) => x.toFixed(1))} / ${c.max.map((x) => x.toFixed(1))}]`; return false; } }
  if (props) for (const q of st.props) if (q.k !== 'pickup' && q.k !== 'glass' && rayBox(ray, q.min, q.max) < len - 0.05) { blocker = `a ${q.k}`; return false; }
  return true;
}
function onScreen(cam: V3, look: V3, p: V3, margin = 0.94) {
  const f = norm(sub(look, cam)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f), v = sub(p, cam);
  const z = dot(v, f); if (z <= 0.5) return false;
  const tv = Math.tan((VFOV / 2) * Math.PI / 180);
  return Math.abs(dot(v, r) / z) < tv * ASPECT * margin && Math.abs(dot(v, u) / z) < tv * margin;
}
const inside = (st: Stage, p: V3) => st.covers.some((c) => p[0] > c.min[0] + 0.02 && p[0] < c.max[0] - 0.02 && p[1] > c.min[1] + 0.02 && p[1] < c.max[1] - 0.02 && p[2] > c.min[2] + 0.02 && p[2] < c.max[2] - 0.02);

/** where the camera comes from to reach a stop: the stop before it, or the one whose next or choice leads here */
function prevCam(st: StageDef, si: number): V3 | null {
  const id = st.shots[si].id;
  if (id) { const from = st.shots.findIndex((s) => s.next === id || s.choice?.left === id || s.choice?.right === id); if (from >= 0) return st.shots[from].cam; }
  const p = st.shots[si - 1]; return p && !p.next && !p.choice ? p.cam : null;
}
function problems(st: StageDef) {
  const out: string[] = [];
  st.shots.forEach((s, si) => {
    const tag = `${st.name} stop ${si}${s.id ? ' (' + s.id + ')' : ''}`;
    // the camera must not pass through walls on its way here
    const prev = si === 0 ? s.via?.[0] ?? s.cam : prevCam(st, si);
    const pts: V3[] = [...(prev ? [prev] : []), ...(s.via ?? []), s.cam];
    for (let i = 1; i < pts.length && !s.cut; i++) {
      const a = pts[i - 1], b = pts[i], n = Math.ceil(Math.hypot(...sub(b, a)) / 0.4);
      for (let k = 0; k <= n; k++) { const p: V3 = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, a[2] + (b[2] - a[2]) * k / n]; if (inside(st, p)) { out.push(`${tag}: camera passes through a wall at ${p.map((x) => x.toFixed(1))}`); break; } }
    }
    if (inside(st, s.cam)) out.push(`${tag}: camera inside a wall`);
    // nor walk into anything a person couldn't step over
    for (let i = 1; i < pts.length && !s.cut; i++) {
      const a = pts[i - 1], b = pts[i], n = Math.ceil(Math.hypot(...sub(b, a)) / 0.3);
      let hitAt = -1;
      for (let k = 0; k <= n && hitAt < 0; k++) {
        const p: V3 = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, a[2] + (b[2] - a[2]) * k / n], feet = p[1] - 1.6;
        st.covers.forEach((c, ci) => { if (hitAt < 0 && c.max[1] > feet + 1.12 && c.min[1] < feet + 1.5 && p[0] > c.min[0] - 0.25 && p[0] < c.max[0] + 0.25 && p[2] > c.min[2] - 0.25 && p[2] < c.max[2] + 0.25) { hitAt = k; out.push(`${tag}: camera walks into ${st.tags?.[ci]} at ${p.map((x) => x.toFixed(1))}`); } });
      }
    }
    for (const sp of s.spawns) {
      const who = `${tag} ${sp.k} t=${sp.t} ${sp.how} at ${sp.at.map((x) => x.toFixed(1))}`;
      const a = figure(sp, s.cam), feet: V3 = [sp.at[0], sp.at[1] + 0.1, sp.at[2]];
      if (inside(st, feet)) out.push(`${who}: stands inside a wall`);
      if (sp.from && inside(st, [sp.from[0], sp.from[1] + 0.1, sp.from[2]]) && sp.how !== 'drop') out.push(`${who}: starts inside a wall`);
      const d = Math.hypot(...sub(sp.at, s.cam));
      if (d < 3 || d > 42) out.push(`${who}: ${d.toFixed(1)} m away`);
      const h = headOf(a), c = chest(a), gun = hitParts(a).find((p) => p.part === 'gun')?.c;
      if (!onScreen(s.cam, s.look, c)) out.push(`${who}: off screen`);
      if (!clear(st, s.cam, h) || !clear(st, s.cam, [h[0], h[1] - 0.1, h[2]])) out.push(`${who}: head hidden by ${blocker}`);
      else if (!clear(st, s.cam, [c[0], c[1] + 0.08, c[2]]) && !(gun && clear(st, s.cam, gun))) out.push(`${who}: body hidden by ${blocker}`);
      if (sp.k === 'boss') for (const q of sp.spots ?? []) { const b2 = figure({ ...sp, at: q }, s.cam); if (!clear(st, s.cam, headOf(b2)) || !clear(st, s.cam, chest(b2))) out.push(`${who}: boss spot ${q.map((x) => x.toFixed(1))} head hidden`); if (!onScreen(s.cam, s.look, chest(b2))) out.push(`${who}: boss spot off screen`); }
    }
    if (s.choice) s.choice.at.forEach((p, i) => { if (!onScreen(s.cam, s.look, p)) out.push(`${tag}: sign ${i} off screen`); if (!clear(st, s.cam, p, false)) out.push(`${tag}: sign ${i} hidden`); });
    st.props.forEach((p) => { if (p.k === 'pickup' && p.shot === si) { const c: V3 = [(p.min[0] + p.max[0]) / 2, (p.min[1] + p.max[1]) / 2, (p.min[2] + p.max[2]) / 2]; if (!onScreen(s.cam, s.look, c)) out.push(`${tag}: pickup off screen`); if (!clear(st, s.cam, c, false)) out.push(`${tag}: pickup hidden`); } });
  });
  // every gas cylinder and drum can be seen and shot from some stop
  st.props.forEach((p) => {
    if (p.k !== 'gas' && p.k !== 'drum') return;
    const c: V3 = [(p.min[0] + p.max[0]) / 2, p.min[1] + (p.max[1] - p.min[1]) * 0.7, (p.min[2] + p.max[2]) / 2];
    const ok = st.shots.some((s) => Math.hypot(...sub(c, s.cam)) < 30 && onScreen(s.cam, s.look, c) && clear(st, s.cam, c, false));
    if (!ok) out.push(`${st.name}: the ${p.k} at ${c.map((x) => x.toFixed(1))} can't be shot from any stop`);
  });
  return out;
}

/** a computer player: picks the gangster closest to firing, waits a reaction time, swings the gun over
 *  (which takes longer the further it has to move) and shoots; reloading takes a moment too */
function bot(st: StageDef, diff: number, react: number, seed: number, branch: (g: Game) => boolean, swing = 0.25, reloadT = 0.35) {
  const g = newGame(st, diff, seed);
  const seen = new Map<number, number>();
  let t = 0, kills = 0, lastBomb = -1, busy = 0, aimDir: V3 = [0, 0, -1];
  const dirTo = (p: V3) => norm(sub(p, g.cam));
  while (g.phase !== 'done' && g.phase !== 'over' && t < 900) {
    const dt = 1 / 60;
    step(g, st, dt); t += dt; busy -= dt;
    g.events.length = 0;
    if (busy > 0) continue;
    if (g.phase === 'choose') { const c = g.shot.choice!; const p = c.at[branch(g) ? 0 : 1]; trigger(g, st, [{ o: g.cam, d: dirTo(p) }]); continue; }
    if (g.ammo === 0) { reload(g); busy = reloadT; continue; }
    if (g.cool > 0) continue;
    const bomb = g.thrown.find((b) => b.t > react * 0.7);
    if (bomb && bomb.id !== lastBomb) { const d = dirTo([bomb.x, bomb.y, bomb.z]); trigger(g, st, [{ o: g.cam, d }]); lastBomb = bomb.id; aimDir = d; busy = swing * 0.5; continue; }
    let best: Actor | null = null, bestRing = -1;
    // glass in the way gets shot out first
    const pane = g.actors.filter(hostile).map((a) => probe(g, st, { o: g.cam, d: dirTo(chest(a)) })).find((h) => h.kind === 'prop' && st.props[h.p!].k === 'glass');
    if (pane) { const q = st.props[pane.p!]; trigger(g, st, [{ o: g.cam, d: dirTo([(q.min[0] + q.max[0]) / 2, (q.min[1] + q.max[1]) / 2, (q.min[2] + q.max[2]) / 2]) }]); busy = swing; continue; }
    for (const a of g.actors) {
      if (!hostile(a)) continue;
      const target = [chest(a), headOf(a)].find((p) => probe(g, st, { o: g.cam, d: dirTo(p) }).a === a);
      if (!target) { seen.delete(a.id); continue; }
      if (!seen.has(a.id)) seen.set(a.id, t);
      if (t - seen.get(a.id)! < react) continue;
      if (a.ring > bestRing) { bestRing = a.ring; best = a; }
    }
    if (best) {
      const aim = [chest(best), headOf(best)].find((p) => probe(g, st, { o: g.cam, d: dirTo(p) }).a === best)!, d = dirTo(aim);
      const turn = Math.acos(Math.max(-1, Math.min(1, dot(d, aimDir))));
      if (turn > 0.03) { aimDir = d; busy = swing * (0.4 + turn * 2.5); continue; }
      const r = trigger(g, st, [{ o: g.cam, d }]);
      if (r?.[0].kind === 'actor' && best.st === 'dead') kills++;
    }
  }
  return { g, t, kills, acc: accuracy(g.stats) };
}

describe('Operation Bichhu', () => {
  for (const make of STAGES) {
    const st = make();
    it(`${st.name}: every gangster can be seen and shot from the camera`, () => {
      const p = problems(st);
      if (p.length) console.log(p.join('\n'));
      expect(p).toEqual([]);
    });
    it(`${st.name}: a quick player gets through both ways, an idle one does not`, () => {
      for (const left of [true, false]) {
        const r = bot(st, 1, 0.45, 3, () => left);
        console.log(`${st.name} ${left ? 'left' : 'right'}: ${r.g.phase} in ${r.t.toFixed(0)}s, lives ${r.g.lives}, score ${r.g.score}, kills ${r.g.stats.kills}, acc ${r.acc}%`);
        expect(r.g.phase).toBe('done');
        expect(r.g.lives).toBeGreaterThanOrEqual(1);
        expect(r.t).toBeGreaterThan(70); expect(r.t).toBeLessThan(420);
      }
      for (const [name, react, swing] of [['average', 0.6, 0.32], ['slow', 0.85, 0.45]] as const) for (const d of [0, 1, 2]) {
        const r = bot(st, d, react, 4, () => d % 2 === 0, swing, 0.45);
        console.log(`${st.name} ${name} player, ${['easy', 'normal', 'hard'][d]}: ${r.g.phase} in ${r.t.toFixed(0)}s, lives ${r.g.lives}/${[8, 5, 4][d]}, hurt ${r.g.stats.hurt}`);
      }
      const idle = newGame(st, 1, 5);
      for (let i = 0; i < 60 * 300 && idle.phase !== 'over'; i++) { step(idle, st, 1 / 60); if (idle.phase === 'choose') { const c = idle.shot.choice!; trigger(idle, st, [{ o: idle.cam, d: norm(sub(c.at[0], idle.cam)) }]); } }
      expect(idle.phase).toBe('over');
    });
  }
});
