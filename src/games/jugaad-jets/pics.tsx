/** Jugaad Jets — small pictures for the menus: robots, parts, arenas. */
import { useEffect, useRef } from 'preact/hooks';
import { GADGETS, LAUNCHERS, TAPES, type Item } from './data';
import { FONT, SHOUT, Sheet, item, newCanvas, robot, type C, type Pose } from './art';
import { TILE, paintTile, themeOf } from './scenery';
import { worldOf } from './maps';

const dprOf = () => Math.min(2, (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1);
/** a canvas drawn by f; live: again every frame */
export function Pic({ w, h, f, live, deps = [], cls }: { w: number; h: number; f: (c: C, t: number, w: number, h: number) => void; live?: boolean; deps?: any[]; cls?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const e = ref.current, c = e?.getContext('2d') as C | null | undefined; if (!e || !c) return;
    const k = dprOf(); e.width = w * k; e.height = h * k; let raf = 0, t0 = 0;
    const draw = (t: number) => { c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, w, h); try { f(c, t, w, h); } catch (err) { console.error(err); return; } if (live) raf = requestAnimationFrame((n) => { t0 ||= n; draw((n - t0) / 1000 + 0.3); }); };
    draw(0.3); return () => cancelAnimationFrame(raf);
  }, [w, h, live, ...deps]);
  return <canvas ref={ref} class={cls} style={{ width: `${w}px`, height: `${h}px` }} />;
}
const sheet = new Sheet(3);
export const still: Pose = { look: 0, paint: 0, face: 1, aim: -0.1, vx: 0, vy: 0, ground: true, walk: 0, go: 0, t: 0, mood: 'calm', held: null, tape: null };
export const RobotPic = ({ look, paint, size = 96, live, pose }: { look: number; paint: number; size?: number; live?: boolean; pose?: Partial<Pose> }) => (
  <Pic w={size} h={size} live={live} deps={[look, paint, JSON.stringify(pose ?? {})]} f={(c, t) => { c.translate(size * 0.5, size * 0.62); const k = size / 104; c.scale(k, k); robot(c, sheet, { ...still, look, paint, t, blink: live && t % 3.4 > 3.28, ...pose }); }} />
);
export const ItemPic = ({ it, size = 64 }: { it: Item; size?: number }) => <Pic w={size} h={size * 0.8} deps={[JSON.stringify(it)]} f={(c) => { c.translate(size / 2, size * 0.42); const k = size / (it.t === 'launcher' ? 92 : 52); c.scale(k, k); item(c, it); }} />;

// ------------------------------------------------------------------ arenas in small
const thumbs = new Map<string, HTMLCanvasElement>(), waiting = new Map<string, Set<() => void>>(); let busy = false; const queue: string[] = [];
function work() {
  if (busy || !queue.length) return; busy = true;
  const id = queue.shift()!, w = worldOf(id), { def } = w, W = 360, k = W / def.w, H = Math.round(def.h * k), e = newCanvas(W, H), c = e.getContext('2d') as C | null; if (!c) { busy = false; return; }
  const jobs: (() => void)[] = [() => { for (const L of themeOf(def.id).layers) { const q = newCanvas(W, H), d = q.getContext('2d')!; d.scale(k, k); L.draw(d, def.w, def.h); c.drawImage(q, 0, 0); } }];
  for (let ty = 0; ty * TILE < def.h; ty++) for (let tx = 0; tx * TILE < def.w; tx++) jobs.push(() => c.drawImage(paintTile(w, tx, ty, 0.25), tx * TILE * k, ty * TILE * k, TILE * k + 0.5, TILE * k + 0.5));
  jobs.push(() => { if (def.water) { c.fillStyle = 'rgba(31,122,140,.6)'; c.fillRect(0, def.water * k, W, H); } });
  const next = () => { const t0 = performance.now(); while (jobs.length && performance.now() - t0 < 10) jobs.shift()!(); if (jobs.length) { setTimeout(next, 12); return; } thumbs.set(id, e); busy = false; waiting.get(id)?.forEach((f) => f()); waiting.delete(id); setTimeout(work, 12); };
  setTimeout(next, 0);
}
export function MapPic({ id, w = 168, h = 92 }: { id: string; w?: number; h?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const e = ref.current, c = e?.getContext('2d'); if (!e || !c) return; let on = true; const k = dprOf(); e.width = w * k; e.height = h * k;
    const draw = () => { const p = thumbs.get(id); if (!on || !p) return; const s = Math.max(e.width / p.width, e.height / p.height); c.drawImage(p, (e.width - p.width * s) / 2, (e.height - p.height * s) * 0.62, p.width * s, p.height * s); };
    if (thumbs.has(id)) draw(); else { const s = waiting.get(id) ?? new Set(); s.add(draw); waiting.set(id, s); if (!queue.includes(id)) queue.push(id); work(); }
    return () => { on = false; };
  }, [id, w, h]);
  return <canvas ref={ref} class="jj-map" style={{ width: `${w}px`, height: `${h}px` }} />;
}
/** the two display faces must be there before anything is painted with them */
export async function fontsReady() {
  const f = (document as any).fonts; if (!f?.load) return;
  await Promise.race([Promise.all([`400 40px Modak`, `800 20px "Baloo 2"`].flatMap((q) => [f.load(q, 'JUGAAD 123'), f.load(q, 'धूम छक्का')])).catch(() => {}), new Promise((r) => setTimeout(r, 1800))]);
}
export { FONT, GADGETS, LAUNCHERS, SHOUT, TAPES };
