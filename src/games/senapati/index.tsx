/** Senapati — build up your village, train an army and raid the bandit camps and rival villages. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import type { SfxName } from '../../core/audio';
import { disk } from '../../core/store';
import { B, HERO, MAP, T, TROOPS, levels, type BKind, type TKind } from './data';
import { STEP, canLand, deploy, deployHero, drum, newBattle, pct, result, step as stepFn, surrender, timeLeft, troopsLeft, type Battle, type VB } from './battle';
import { CAMPS, banditArmy, banditPlan, campLayout, housingOf, raidVillage, runPlan, searchCost, shareLoot } from './layouts';
import {
  WHY, akharaLevel, allowed, applyDefence, applyRaid, armySize, barracksLevel, buildCost, builders, busy, canBuild, canHeroUp, canPlace, canResearch, canTrain, canUpgrade, capOf, clear, collect, countOf, freeSpot,
  hasPavilion, heroHp, heroUp, housing, layoutOf, moveTo, newVillage, palaceLevel, place, queuedSize, research, resOf, stockOf, tick, train, untrain, upgrade, upgradeCost, type Bld, type Village,
} from './village';
import type { Scene as SceneT, VBld } from './scene';

const SAVE = 'senapati:village';
type Panel = null | 'shop' | 'army' | 'research' | 'hero' | 'map' | 'log';
interface Fight { bt: Battle; name: string; type: 'camp' | 'raid' | 'defence'; camp?: number; seed: number; plan?: ReturnType<typeof banditPlan>; done?: { k: number }; speed: number; heroWent: boolean; applied: boolean; p: number; layout: VB[]; who?: string }
const fmt = (n: number) => (n >= 100000 ? `${Math.round(n / 1000)}k` : n >= 10000 ? `${(n / 1000).toFixed(1)}k` : String(Math.floor(n)));
const secs = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return s >= 60 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s` : `${s}s`; };
const clock = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
const SND: Record<string, [SfxName, number]> = { deploy: ['whoosh', 0.08], hero: ['power', 0.5], drum: ['cheer', 0.5], keg: ['boom', 0.4], boom: ['boom', 0.22], star: ['chime', 0.7], 'fire:cannon': ['shoot', 0.12], 'fire:archer': ['whoosh', 0.06], 'fire:mortar': ['thud', 0.28], 'fire:skybow': ['shoot', 0.1], 'fire:fire': ['whoosh', 0.12], 'trap:bomb': ['boom', 0.5], 'trap:spikes': ['hurt', 0.4], stomp: ['thud', 0.1], hit: ['tick', 0.03] };
const SHOP: { tab: string; kinds: BKind[] }[] = [
  { tab: 'Economy', kinds: ['mine', 'farm', 'treasury', 'granary', 'hut'] },
  { tab: 'Army', kinds: ['camp', 'barracks', 'akhara', 'pavilion'] },
  { tab: 'Defence', kinds: ['cannon', 'archer', 'mortar', 'skybow', 'fire'] },
  { tab: 'Walls & traps', kinds: ['wall', 'bomb', 'spikes'] },
];

function load(seed: number): Village {
  const v = disk.get<Village | null>(SAVE, null);
  if (v && v.v === 1 && Array.isArray(v.bld)) return v;
  return newVillage(seed);
}
/** the village as the scene draws it */
function viewOf(v: Village, now: number, hide = -1): VBld[] {
  const gCap = capOf(v, 'gold') || 1;
  return v.bld.filter((b) => b.id !== hide).map((b) => ({ id: b.id, kind: b.kind, lvl: b.lvl, x: b.x, y: b.y, state: b.lvl < 1 ? 'build' : b.up && b.up.to > 0 ? 'up' : 'ok', fill: b.kind === 'treasury' ? Math.min(1, v.gold / gCap) : undefined }));
}
function viewOfBattle(bt: Battle, mine: boolean): VBld[] {
  return bt.b.map((s) => ({ id: s.id, kind: s.kind, lvl: s.lvl, x: s.x, y: s.y, state: s.cat === 'trap' ? (s.dead || !(mine || s.seen) ? 'hidden' : 'ok') : s.dead ? 'rubble' : 'ok', fill: s.kind === 'treasury' ? Math.max(0, 1 - s.took) * (s.gold > 0 ? 1 : 0) : undefined }));
}
const bldAt = (v: Village, x: number, y: number) => v.bld.find((b) => { const s = B[b.kind].size; return x >= b.x && x < b.x + s && y >= b.y && y < b.y + s; });

function Senapati({ sfx, onEnd, seed }: GameProps) {
  const vr = useRef<Village>(load(seed));
  const v = vr.current;
  const [, setVer] = useState(0);
  const commit = () => { disk.set(SAVE, vr.current); setVer((n) => n + 1); };
  const [mode, setMode] = useState<'home' | 'battle'>('home');
  const [panel, setPanel] = useState<Panel>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [placing, setPlacing] = useState<{ kind: BKind; x: number; y: number; dir?: [number, number] } | null>(null);
  const [toast, setToastS] = useState<{ t: string; at: number } | null>(null);
  const [noGL, setNoGL] = useState(false);
  const [troop, setTroop] = useState<TKind | 'hero' | null>(null);
  const [shown, setShown] = useState<{ stars: number; pct: number; gold: number; grain: number; name: string; type: Fight['type']; full: boolean } | null>(null);
  const [incoming, setIncoming] = useState<string | null>(null);
  const [, setFrame] = useState(0);
  const scene = useRef<SceneT | null>(null), box = useRef<HTMLDivElement>(null), fight = useRef<Fight | null>(null);
  const floats = useRef<{ x: number; y: number; t: string; col: string; at: number }[]>([]);
  const st = useRef({ drag: null as null | { id: number; x: number; y: number; ok: boolean }, lastSync: 0, sounds: 0, sndT: 0, zoneGone: false });
  const setToast = (t: string) => setToastS({ t, at: Date.now() });
  const modeRef = useRef(mode); modeRef.current = mode;
  const placingRef = useRef(placing); placingRef.current = placing;
  const selRef = useRef(sel); selRef.current = sel;
  const troopRef = useRef(troop); troopRef.current = troop;
  const panelRef = useRef(panel); panelRef.current = panel;

  const play = (n: SfxName, vol: number) => { const t = performance.now(); if (t - st.current.sndT > 100) { st.current.sndT = t; st.current.sounds = 0; } if (st.current.sounds++ < 4) sfx.play(n, vol); };
  const syncHome = () => { const sc = scene.current; if (sc && modeRef.current === 'home') sc.sync(viewOf(vr.current, Date.now(), st.current.drag?.id ?? -1)); };

  // ------------------------------------------------------------------ the scene and the loop
  useEffect(() => {
    let sc: SceneT | null = null, ro: ResizeObserver | null = null, gone = false, raf = 0, last = performance.now(), acc = 0, slow = 0;
    import('./scene').then(({ Scene }) => {
      if (gone) return;
      try { sc = new Scene(box.current!); } catch { setNoGL(true); return; }
      scene.current = sc;
      ro = new ResizeObserver(() => sc!.resize()); ro.observe(box.current!);
      sc.fit(box.current!.clientHeight > box.current!.clientWidth);
      syncHome();
      const loop = (t: number) => {
        raf = requestAnimationFrame(loop);
        const dt = Math.min(0.1, (t - last) / 1000); last = t;
        const f = fight.current, now = Date.now();
        if (modeRef.current === 'battle' && f) {
          acc += dt * f.speed;
          let n = 0, resync = false;
          while (acc >= STEP && n++ < 40) {
            acc -= STEP;
            if (f.plan && f.done) runPlan(f.bt, f.plan, f.done);
            stepFn(f.bt);
            for (const e of f.bt.events) {
              if (e.startsWith('down:') || e.startsWith('wall:') || e.startsWith('trap:')) resync = true;
              const s = SND[e]; if (s) play(s[0], s[1]);
              if (e.startsWith('down:')) play('thud', 0.35);
            }
            f.bt.events.length = 0;
          }
          if (resync) sc!.sync(viewOfBattle(f.bt, f.type === 'defence'));
          // the red zone fades once the first troops are in
          if (f.bt.deployed && !st.current.zoneGone) { st.current.zoneGone = true; sc!.fadeZone(); }
          sc!.battle(f.bt, dt, t / 1000);
          if (f.bt.phase === 'over' && f.bt.overT > 1.4 && !f.applied) finish(f);
        } else {
          sc!.battle(null, dt, t / 1000);
          slow += dt;
          if (slow > 0.5) { slow = 0; if (selRef.current != null || panelRef.current) setFrame((x) => x + 1); const done = tick(vr.current, now); if (done.length) { for (const d of done) if (d.startsWith('built')) play('place', 0.5); else if (d.startsWith('research') || d.startsWith('hero')) play('chime', 0.5); commit(); syncHome(); } }
        }
        sc!.render();
        drawOverlay(sc!, now);
        if (modeRef.current === 'battle' && Math.floor(t / 120) !== Math.floor((t - dt * 1000) / 120)) setFrame((x) => x + 1);
      };
      raf = requestAnimationFrame(loop);
    }).catch(() => setNoGL(true));
    return () => { gone = true; cancelAnimationFrame(raf); ro?.disconnect(); sc?.dispose(); scene.current = null; };
  }, []);

  // the bandits come calling now and then
  useEffect(() => {
    const id = setInterval(() => {
      const vv = vr.current, now = Date.now();
      if (modeRef.current !== 'home' || incoming || palaceLevel(vv) < 2 || now < vv.nextAttack || placingRef.current) return;
      const who = ['Daku Mangal Singh', 'Kaali Ganga', 'Sultana', 'Bhairon Daku', 'Lakhan Lutera', 'Jaggu Badshah'][Math.floor(Math.random() * 6)];
      setIncoming(who);
    }, 3000);
    return () => clearInterval(id);
  }, [incoming]);

  // ------------------------------------------------------------------ overlay: bars, timers, stores to collect
  const drawOverlay = (sc: SceneT, now: number) => {
    const g = sc.clearOverlay(), f = fight.current;
    const bar = (x: number, y: number, w: number, k: number, col: string) => { g.fillStyle = 'rgba(13,17,23,.75)'; g.fillRect(x - w / 2 - 1, y - 1, w + 2, 6); g.fillStyle = col; g.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, k)), 4); };
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (modeRef.current === 'battle' && f) {
      for (const s of f.bt.b) {
        if (s.dead || s.cat === 'trap' || s.cat === 'obstacle' || s.hp >= s.max || s.hitT > 2.5) continue;
        const p = sc.screenOf(s.cx, s.cy, s.cat === 'wall' ? 1.4 : sc.topOf(s.id) + 0.3), k = s.hp / s.max;
        bar(p.x, p.y, s.cat === 'wall' ? 18 : 34, k, k > 0.5 ? '#3fb950' : k > 0.25 ? '#d29922' : '#f85149');
      }
      for (const u of f.bt.u) {
        if (u.dead || (u.hp >= u.max && u.kind !== 'hero')) continue;
        const p = sc.screenOf(u.x, u.y, u.air ? 3.1 : u.kind === 'hathi' ? 2.2 : u.kind === 'hero' ? 2.0 : 1.0), k = u.hp / u.max;
        bar(p.x, p.y, u.kind === 'hero' ? 30 : u.kind === 'hathi' || u.air ? 22 : 12, k, u.kind === 'hero' ? '#e3b341' : f.type === 'defence' ? '#f85149' : '#58a6ff');
      }
    } else {
      const vv = vr.current;
      for (const b of vv.bld) {
        const s = B[b.kind].size, cx = b.x + s / 2, cy = b.y + s / 2;
        if (b.up) {
          const p = sc.screenOf(cx, cy, sc.topOf(b.id) + 0.5), k = (now - b.up.start) / (b.up.end - b.up.start);
          bar(p.x, p.y, 44, k, '#58a6ff');
          g.font = "700 11px 'JetBrains Mono', monospace"; g.lineWidth = 3; g.strokeStyle = 'rgba(13,17,23,.85)'; g.fillStyle = '#e6edf3';
          g.strokeText(secs(b.up.end - now), p.x, p.y - 9); g.fillText(secs(b.up.end - now), p.x, p.y - 9);
        } else if (B[b.kind].rate && b.lvl > 0) {
          const stock = stockOf(b, now), hold = B[b.kind].hold![b.lvl - 1];
          if (stock >= Math.max(10, hold * 0.12)) {
            const p = sc.screenOf(cx, cy, sc.topOf(b.id) + 0.6), full = stock >= hold * 0.999;
            g.fillStyle = full ? '#f0f6fc' : 'rgba(240,246,252,.88)'; g.beginPath(); g.arc(p.x, p.y, 13, 0, Math.PI * 2); g.fill();
            g.strokeStyle = full ? '#d29922' : '#8b949e'; g.lineWidth = 2; g.stroke();
            if (b.kind === 'mine') { g.fillStyle = '#e3b341'; g.beginPath(); g.arc(p.x, p.y, 7, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#9e6a03'; g.lineWidth = 1.5; g.stroke(); }
            else { g.strokeStyle = '#c99a3b'; g.lineWidth = 2; for (const dx of [-3, 0, 3]) { g.beginPath(); g.moveTo(p.x + dx * 0.5, p.y + 7); g.quadraticCurveTo(p.x + dx, p.y, p.x + dx * 1.4, p.y - 6); g.stroke(); } }
          }
        }
      }
    }
    floats.current = floats.current.filter((q) => now - q.at < 1200);
    for (const q of floats.current) { const k = (now - q.at) / 1200, p = sc.screenOf(q.x, q.y, 2 + k * 1.5); g.globalAlpha = 1 - k; g.font = "900 15px 'JetBrains Mono', monospace"; g.lineWidth = 4; g.strokeStyle = 'rgba(13,17,23,.9)'; g.fillStyle = q.col; g.strokeText(q.t, p.x, p.y); g.fillText(q.t, p.x, p.y); g.globalAlpha = 1; }
  };

  // ------------------------------------------------------------------ battles
  const begin = (f: Fight) => {
    fight.current = f; setShown(null); setPanel(null); setSel(null); setPlacing(null); st.current.zoneGone = false;
    const sc = scene.current;
    if (sc) { sc.setSelected(null); sc.setGhost(null); sc.clearZone(); sc.sync(viewOfBattle(f.bt, f.type === 'defence')); sc.fit(box.current!.clientHeight > box.current!.clientWidth); if (f.type !== 'defence') sc.showZone(f.bt, false); }
    const first = TROOPS.find((k) => f.bt.army[k] > 0) ?? (f.bt.hero ? 'hero' : null);
    setTroop(first); setMode('battle'); modeRef.current = 'battle';
  };
  const heroFor = () => { const vv = vr.current, now = Date.now(); if (!hasPavilion(vv) || vv.hero.up) return null; const hp = heroHp(vv, now); return hp >= HERO.hp[vv.hero.lvl - 1] * 0.2 ? { lvl: vv.hero.lvl, hp } : null; };
  const startCamp = (i: number) => {
    const vv = vr.current, lay = campLayout(i), left = vv.camp.left[i] ?? CAMPS[i].loot;
    shareLoot(lay, left);
    const bt = newBattle({ layout: lay, army: { ...vv.army }, tl: vv.tl, hero: heroFor(), seed: Date.now() & 0xffff });
    if (!armySize(vv) && !bt.hero) { setToast('Train some troops first'); return; }
    begin({ bt, name: CAMPS[i].name, type: 'camp', camp: i, seed: 0, speed: 1, heroWent: false, applied: false, p: CAMPS[i].p, layout: lay });
  };
  const startRaid = (again = false) => {
    const vv = vr.current, cost = searchCost(palaceLevel(vv));
    if (!armySize(vv) && !heroFor()) { setToast('Train some troops first'); return; }
    if (vv.gold < cost) { setToast(`Searching costs ${cost} gold`); return; }
    vv.gold -= cost; vv.searches++; commit();
    const sd = (vv.seed * 31 + vv.searches * 977) >>> 0, r = raidVillage(palaceLevel(vv), sd);
    const bt = newBattle({ layout: r.layout, army: { ...vv.army }, tl: vv.tl, hero: heroFor(), seed: sd });
    begin({ bt, name: r.name, type: 'raid', seed: sd, speed: 1, heroWent: false, applied: false, p: r.p, layout: r.layout });
    if (again) play('whoosh', 0.3);
  };
  const startDefence = (who: string, watch: boolean) => {
    const vv = vr.current, now = Date.now(), p = palaceLevel(vv), sd = (now & 0xffffff) ^ vv.seed;
    const lay = layoutOf(vv, now), room = housing(vv) || 20;
    // the bandits bring an army about two thirds the size of the camps you have built
    const army = banditArmy(p, sd), k = Math.max(0.4, (room * 0.65) / Math.max(1, housingOf(army)));
    for (const t of Object.keys(army) as TKind[]) army[t] = Math.max(1, Math.round(army[t]! * k));
    const tl = Math.min(5, Math.max(1, p - 1));
    const bt = newBattle({ layout: lay, army, tl: { lathait: tl, archer: tl, chor: tl, hathi: tl, sapper: tl, carpet: tl }, seed: sd });
    const plan = banditPlan(bt, sd);
    const f: Fight = { bt, name: who, type: 'defence', seed: sd, plan, done: { k: 0 }, speed: 1.5, heroWent: false, applied: false, p, layout: lay, who };
    setIncoming(null);
    if (watch) { begin(f); return; }
    // or just learn how it went
    let n = 0;
    while (bt.phase !== 'over' && n++ < 30 * 240) { runPlan(bt, plan, f.done!); stepFn(bt); bt.events.length = 0; }
    fight.current = f; finish(f);
  };
  const finish = (f: Fight) => {
    f.applied = true;
    const vv = vr.current, now = Date.now(), r = result(f.bt);
    if (f.type === 'defence') {
      const taken = f.bt.b.filter((s) => s.gold || s.grain).map((s) => ({ id: s.id, gold: s.gold * s.took, grain: s.grain * s.took }));
      applyDefence(vv, taken, now);
      vv.log.unshift({ at: now, who: f.who ?? 'Bandits', stars: r.stars, pct: r.pct, gold: r.gold, grain: r.grain, seed: f.seed, army: Object.fromEntries(Object.entries(f.bt.army)) as any, layout: f.layout, seen: true });
      vv.log = vv.log.slice(0, 6);
      vv.nextAttack = now + (18 + Math.random() * 14) * 60000;
      setShown({ stars: r.stars, pct: r.pct, gold: r.gold, grain: r.grain, name: f.name, type: 'defence', full: false });
    } else {
      const gold0 = vv.gold, grain0 = vv.grain;
      applyRaid(vv, r, f.bt.hero?.out ?? false, now);
      const full = vv.gold - gold0 < r.gold - 1 || vv.grain - grain0 < r.grain - 1;
      if (f.type === 'camp' && f.camp !== undefined) {
        const i = f.camp, old = vv.camp.stars[i] ?? 0, left = vv.camp.left[i] ?? CAMPS[i].loot;
        vv.camp.stars[i] = Math.max(old, r.stars);
        // what wouldn't fit in your stores stays in the camp for next time
        vv.camp.left[i] = { gold: Math.max(0, Math.round(left.gold - (vv.gold - gold0))), grain: Math.max(0, Math.round(left.grain - (vv.grain - grain0))) };
        if (vv.camp.stars.filter((x) => x > 0).length === CAMPS.length && old === 0 && i === CAMPS.length - 1) setTimeout(() => onEnd({ won: true, score: vv.camp.stars.reduce((a, b) => a + b, 0), text: `Every bandit camp has fallen — ${vv.camp.stars.reduce((a, b) => a + b, 0)} of ${CAMPS.length * 3} stars.` }), 2500);
      }
      setShown({ stars: r.stars, pct: r.pct, gold: r.gold, grain: r.grain, name: f.name, type: f.type, full });
    }
    const good = f.type === 'defence' ? r.stars === 0 : r.stars > 0;
    sfx.play(good ? 'win' : 'lose', 0.6);
    commit();
  };
  const goHome = () => {
    fight.current = null; setShown(null); setMode('home'); setTroop(null);
    const sc = scene.current; if (sc) { sc.clearZone(); sc.battle(null, 0, 0); sc.fit(box.current!.clientHeight > box.current!.clientWidth); }
    modeRef.current = 'home'; syncHome();
  };

  // ------------------------------------------------------------------ input
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const pts = new Map<number, { x: number; y: number; sx: number; sy: number; t: number; moved: boolean }>();
    let pinch = 0, hold: number | null = null, grab: null | { kind: 'move' | 'ghost'; id: number; ox: number; oy: number } = null;
    const local = (e: PointerEvent) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const tile = (x: number, y: number) => scene.current?.pick(x, y) ?? null;
    const landAt = (x: number, y: number) => {
      const f = fight.current, sc = scene.current, p = tile(x, y);
      if (!f || !sc || !p || f.type === 'defence' || f.bt.phase === 'over') return;
      const k = troopRef.current;
      if (!k) return;
      if (!canLand(f.bt, p.x, p.y)) { sc.showZone(f.bt); return; }
      if (k === 'hero') { if (deployHero(f.bt, p.x, p.y)) { f.heroWent = true; setTroop(TROOPS.find((q) => f.bt.army[q] > 0) ?? null); } return; }
      if (!deploy(f.bt, k, p.x, p.y)) return;
      if (f.bt.army[k] <= 0) { const next = TROOPS.find((q) => f.bt.army[q] > 0) ?? (f.bt.hero && !f.bt.hero.out ? 'hero' : null); setTroop(next); }
    };
    const down = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId);
      const p = local(e);
      pts.set(e.pointerId, { x: p.x, y: p.y, sx: p.x, sy: p.y, t: performance.now(), moved: false });
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); grab = null; if (hold) { clearInterval(hold); hold = null; } return; }
      grab = null;
      if (modeRef.current === 'home') {
        const t = tile(p.x, p.y), pl = placingRef.current;
        if (t && pl) { const s = B[pl.kind].size; if (t.x >= pl.x && t.x < pl.x + s && t.y >= pl.y && t.y < pl.y + s) grab = { kind: 'ghost', id: -1, ox: t.x - pl.x, oy: t.y - pl.y }; }
        else if (t && selRef.current != null) { const b = bldAt(vr.current, Math.floor(t.x), Math.floor(t.y)); if (b && b.id === selRef.current && B[b.kind].cat !== 'obstacle') grab = { kind: 'move', id: b.id, ox: t.x - b.x, oy: t.y - b.y }; }
      } else if (modeRef.current === 'battle') {
        // hold to keep landing troops
        const at = { ...p };
        hold = setTimeout(() => { hold = setInterval(() => { const q = pts.get(e.pointerId); if (q && !q.moved) landAt(at.x, at.y); }, 110) as unknown as number; }, 380) as unknown as number;
      }
    };
    const move = (e: PointerEvent) => {
      const q = pts.get(e.pointerId);
      if (!q) return;
      const p = local(e), sc = scene.current;
      if (pts.size === 2 && sc) {
        const others = [...pts.entries()].find(([id]) => id !== e.pointerId)![1], d = Math.hypot(p.x - others.x, p.y - others.y);
        if (pinch > 0) sc.zoomBy(pinch / Math.max(1, d));
        pinch = d; sc.pan((p.x - q.x) / 2, (p.y - q.y) / 2);
        q.x = p.x; q.y = p.y; q.moved = true; return;
      }
      if (!q.moved && Math.hypot(p.x - q.sx, p.y - q.sy) > 8) { q.moved = true; if (hold) { clearTimeout(hold); clearInterval(hold); hold = null; } }
      if (!q.moved || !sc) return;
      if (grab && modeRef.current === 'home') {
        const t = tile(p.x, p.y);
        if (t) {
          if (grab.kind === 'ghost') { const pl = placingRef.current!; const nx = Math.round(t.x - grab.ox), ny = Math.round(t.y - grab.oy); if (nx !== pl.x || ny !== pl.y) setPlacing({ ...pl, x: nx, y: ny }); }
          else { const b = vr.current.bld.find((x) => x.id === grab!.id)!; const nx = Math.round(t.x - grab.ox), ny = Math.round(t.y - grab.oy); st.current.drag = { id: b.id, x: nx, y: ny, ok: canPlace(vr.current, b.kind, nx, ny, b.id) }; sc.setGhost({ kind: b.kind, lvl: b.lvl || 1, x: nx, y: ny, ok: st.current.drag.ok }); sc.setSelected(null); syncHome(); }
        }
      } else sc.pan(p.x - q.x, p.y - q.y);
      q.x = p.x; q.y = p.y;
    };
    const up = (e: PointerEvent) => {
      const q = pts.get(e.pointerId);
      pts.delete(e.pointerId);
      if (hold) { clearTimeout(hold); clearInterval(hold); hold = null; }
      if (pts.size) { pinch = 0; return; }
      const drag = st.current.drag;
      if (drag) {
        st.current.drag = null; scene.current?.setGhost(null);
        if (drag.ok && moveTo(vr.current, drag.id, drag.x, drag.y)) { commit(); play('place', 0.3); }
        syncHome(); const b = vr.current.bld.find((x) => x.id === drag.id); if (b) scene.current?.setSelected(b);
        return;
      }
      if (!q || q.moved) return;
      const p = local(e);
      if (modeRef.current === 'battle') { landAt(p.x, p.y); return; }
      tap(p.x, p.y);
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); scene.current?.zoomBy(e.deltaY > 0 ? 1.1 : 0.9); };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('wheel', wheel, { passive: false });
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel); if (hold) { clearTimeout(hold); clearInterval(hold); } };
  }, []);

  const tap = (sx: number, sy: number) => {
    const sc = scene.current, t = sc?.pick(sx, sy);
    if (!sc || !t) return;
    const pl = placingRef.current;
    if (pl) { const s = B[pl.kind].size; setPlacing({ ...pl, x: Math.round(t.x - s / 2), y: Math.round(t.y - s / 2) }); return; }
    const vv = vr.current, b = bldAt(vv, Math.floor(t.x), Math.floor(t.y));
    if (!b) { setSel(null); sc.setSelected(null); setPanel(null); return; }
    // tapping a mine or field brings in what it has
    if (B[b.kind].rate && !b.up) {
      const got = collect(vv, b.id, Date.now()), r = resOf(b.kind)!;
      if (got > 0) { const s = B[b.kind].size; floats.current.push({ x: b.x + s / 2, y: b.y + s / 2, t: `+${got}`, col: r === 'gold' ? '#e3b341' : '#a5d6a7', at: Date.now() }); play('coin', 0.5); commit(); }
      else if (stockOf(b, Date.now()) >= 1 && vv[r] >= capOf(vv, r)) setToast(r === 'gold' ? 'Your treasuries are full' : 'Your granaries are full');
    }
    setSel(b.id); sc.setSelected(b); play('click', 0.2);
  };

  // the ghost follows the placing state
  useEffect(() => {
    const sc = scene.current;
    if (!sc) return;
    if (placing) { const lvl = 1; sc.setGhost({ kind: placing.kind, lvl, x: placing.x, y: placing.y, ok: canPlace(vr.current, placing.kind, placing.x, placing.y) }); sc.setSelected(null); }
    else if (!st.current.drag) sc.setGhost(null);
  }, [placing]);

  const startPlace = (k: BKind) => {
    const vv = vr.current, why = canBuild(vv, k);
    if (why) { setToast(WHY[why]); return; }
    const sc = scene.current, s = B[k].size, cx = Math.round((sc?.target.x ?? MAP / 2) - s / 2), cy = Math.round((sc?.target.y ?? MAP / 2) - s / 2);
    const at = freeSpot(vv, k, cx, cy);
    if (!at) { setToast('No room left in the village'); return; }
    setPanel(null); setSel(null); setPlacing({ kind: k, x: at.x, y: at.y });
  };
  const confirmPlace = () => {
    const pl = placing, vv = vr.current;
    if (!pl) return;
    const why = place(vv, pl.kind, pl.x, pl.y, Date.now());
    if (why) { setToast(WHY[why]); return; }
    play('place', 0.5); commit(); syncHome();
    // walls go on in a line
    if (pl.kind === 'wall' && !canBuild(vv, 'wall')) {
      const dir = pl.dir ?? [1, 0];
      for (const d of [dir, [dir[1], dir[0]], [-dir[0], -dir[1]], [-dir[1], -dir[0]]] as [number, number][]) { const nx = pl.x + d[0], ny = pl.y + d[1]; if (canPlace(vv, 'wall', nx, ny)) { setPlacing({ kind: 'wall', x: nx, y: ny, dir: d }); return; } }
    }
    setPlacing(null);
  };

  // ------------------------------------------------------------------ the picture
  const f = fight.current, bt = f?.bt;
  const now = Date.now();
  const selB = sel != null ? v.bld.find((b) => b.id === sel) ?? null : null;
  const pal = palaceLevel(v);
  try { if (localStorage.getItem('openplay:e2e')) (window as any).__sp = { v, commit, sync: syncHome, camp: startCamp, raid: startRaid, defend: startDefence, fight: () => fight.current, home: goHome, land: (k: TKind | 'hero', x: number, y: number) => { const ff = fight.current; if (!ff) return null; return k === 'hero' ? deployHero(ff.bt, x, y) : deploy(ff.bt, k, x, y); }, beat: () => { const ff = fight.current; return ff ? drum(ff.bt) : false; }, scene: () => scene.current, place: startPlace, confirm: confirmPlace, panel: setPanel, select: (id: number) => { setSel(id); const b = v.bld.find((q) => q.id === id); if (b) scene.current?.setSelected(b); }, step: (s: number) => { const ff = fight.current; if (!ff) return; for (let k = 0; k < s * 30; k++) { if (ff.plan && ff.done) runPlan(ff.bt, ff.plan, ff.done); stepFn(ff.bt); ff.bt.events.length = 0; } scene.current?.sync(viewOfBattle(ff.bt, ff.type === 'defence')); } }; } catch { /* storage may be off */ }

  return (
    <div class="sp-root">
      <div class="sp-stage" ref={box} onContextMenu={(e) => e.preventDefault()} />
      {noGL && <div class="overlay"><div class="panel center"><h2>3D graphics unavailable</h2><p class="muted">Senapati needs WebGL, which this device or browser does not offer.</p></div></div>}
      {mode === 'home' && (
        <>
          <div class="sp-top">
            <span class="sp-pal" title="Palace level">♜ {pal}</span>
            <Res kind="gold" have={v.gold} cap={capOf(v, 'gold')} />
            <Res kind="grain" have={v.grain} cap={capOf(v, 'grain')} />
            <span class="sp-chip" title="Builders at work / builders">⚒ {busy(v)}/{builders(v)}</span>
            <span class="sp-chip" title="Army / room in the camps">⚔ {armySize(v)}/{housing(v)}</span>
          </div>
          {!v.tips && !placing && !selB && !panel && (
            <div class="sp-tips">
              <b>Senapati, your village awaits</b>
              <ol>
                <li>Tap the <b>gold mine</b> and the <b>grain field</b> to bring in what they've made.</li>
                <li><b>Build</b> more mines, fields and stores, and upgrade the <b>palace</b> to unlock more.</li>
                <li>Train troops in the <b>Army</b> with grain.</li>
                <li><b>Raid</b> the first bandit camp — you already have ten lathaits.</li>
              </ol>
              <button class="btn primary" onClick={() => { vr.current.tips = true; commit(); }}>Got it</button>
            </div>
          )}
          {!placing && !selB && (
            <div class="sp-bottom">
              <button class="btn primary big sp-raid" onClick={() => setPanel('map')}>⚔ Raid</button>
              <span style={{ flex: 1 }} />
              <button class="btn big" onClick={() => setPanel('army')}>Army</button>
              <button class="btn big" onClick={() => setPanel('shop')}>Build</button>
              {v.log.length > 0 && <button class="btn big" onClick={() => setPanel('log')}>Raids on you</button>}
            </div>
          )}
          {placing && (
            <div class="sp-bottom sp-confirm">
              <span><b>{B[placing.kind].name}</b> · {buildCost(v, placing.kind) ? `${fmt(buildCost(v, placing.kind))} ${B[placing.kind].res}` : 'free'} · drag it where you want it</span>
              <span style={{ flex: 1 }} />
              <button class="btn" onClick={() => setPlacing(null)}>✕ Cancel</button>
              <button class="btn primary" disabled={!canPlace(v, placing.kind, placing.x, placing.y)} onClick={confirmPlace}>✓ Build</button>
            </div>
          )}
          {selB && !placing && <Sheet b={selB} v={v} now={now} onClose={() => { setSel(null); scene.current?.setSelected(null); }} act={(a) => {
            const vv = vr.current, t = Date.now();
            let why: keyof typeof WHY = '';
            if (a === 'upgrade') why = upgrade(vv, selB.id, t);
            else if (a === 'clear') { why = clear(vv, selB.id, t); }
            else if (a === 'collect') { const got = collect(vv, selB.id, t); if (got) { play('coin', 0.5); const s = B[selB.kind].size; floats.current.push({ x: selB.x + s / 2, y: selB.y + s / 2, t: `+${got}`, col: selB.kind === 'mine' ? '#e3b341' : '#a5d6a7', at: t }); } }
            else if (a === 'train') { setPanel('army'); return; }
            else if (a === 'research') { setPanel('research'); return; }
            else if (a === 'hero') { setPanel('hero'); return; }
            if (why) { setToast(WHY[why]); return; }
            if (a === 'upgrade' || a === 'clear') play('place', 0.4);
            commit(); syncHome();
          }} />}
        </>
      )}
      {mode === 'home' && panel === 'shop' && <ShopPanel v={v} onClose={() => setPanel(null)} pick={startPlace} />}
      {mode === 'home' && panel === 'army' && <ArmyPanel v={v} now={now} onClose={() => setPanel(null)} train={(k) => { const why = train(vr.current, k, Date.now()); if (why) setToast(WHY[why]); else { play('tick', 0.3); commit(); } }} untrain={(i) => { untrain(vr.current, i, Date.now()); commit(); }} />}
      {mode === 'home' && panel === 'research' && <ResearchPanel v={v} now={now} onClose={() => setPanel(null)} go={(k) => { const why = research(vr.current, k, Date.now()); if (why) setToast(WHY[why]); else { play('chime', 0.4); commit(); } }} />}
      {mode === 'home' && panel === 'hero' && <HeroPanel v={v} now={now} onClose={() => setPanel(null)} up={() => { const why = heroUp(vr.current, Date.now()); if (why) setToast(WHY[why]); else { play('chime', 0.4); commit(); } }} />}
      {mode === 'home' && panel === 'map' && <MapPanel v={v} onClose={() => setPanel(null)} camp={startCamp} raid={() => startRaid()} reset={() => { vr.current = newVillage((Date.now() ^ seed) >>> 0); commit(); setPanel(null); setSel(null); syncHome(); }} />}
      {mode === 'home' && panel === 'log' && <LogPanel v={v} onClose={() => setPanel(null)} />}
      {mode === 'home' && incoming && (
        <div class="overlay"><div class="panel center">
          <h2>Bandits at the gates!</h2>
          <p>{incoming}'s gang is raiding your village.</p>
          <div class="row" style={{ justifyContent: 'center' }}><button class="btn primary" onClick={() => startDefence(incoming, true)}>Watch the fight</button><button class="btn" onClick={() => startDefence(incoming, false)}>Just tell me how it went</button></div>
        </div></div>
      )}
      {mode === 'battle' && bt && f && (
        <>
          <div class="sp-top sp-btop">
            <div class="sp-who"><b>{f.type === 'defence' ? `${f.name} attacks!` : f.name}</b><span>{f.type === 'defence' ? 'Your village' : `Palace ${f.p}`} · loot <i class="g">{fmt(bt.avail.gold)}</i> <i class="r">{fmt(bt.avail.grain)}</i></span><span>{f.type === 'defence' ? 'taken' : 'won'} <i class="g">{fmt(bt.loot.gold)}</i> <i class="r">{fmt(bt.loot.grain)}</i></span></div>
            <span style={{ flex: 1 }} />
            <div class="sp-score"><span class="sp-stars">{[0, 1, 2].map((k) => <i key={k} class={k < bt.stars ? 'on' : ''}>★</i>)}</span><b>{pct(bt)}%</b><span class={bt.phase === 'scout' ? 'sp-scout' : ''}>{bt.phase === 'scout' ? `Scout ${clock(timeLeft(bt))}` : clock(timeLeft(bt))}</span></div>
          </div>
          {bt.phase !== 'over' && f.type !== 'defence' && (
            <div class="sp-troops">
              {TROOPS.filter((k) => (bt.army[k] ?? 0) > 0 || vr.current.army[k] > 0).map((k) => (
                <button key={k} class={'sp-card' + (troop === k ? ' on' : '') + (bt.army[k] ? '' : ' out')} onClick={() => setTroop(k)} title={T[k].name}>
                  <span class="sp-ic"><Icon k={k} /></span><b>×{bt.army[k]}</b><i>{T[k].name}</i>
                </button>
              ))}
              {bt.hero && (bt.hero.out
                ? <button class={'sp-card sp-hero' + (bt.hero.used ? ' out' : '')} disabled={bt.hero.used || !bt.u.some((u) => u.kind === 'hero' && !u.dead)} onClick={() => { if (drum(bt)) play('cheer', 0.5); }}><span class="sp-ic"><Icon k="drum" /></span><b>Drum</b><i>rally</i></button>
                : <button class={'sp-card sp-hero' + (troop === 'hero' ? ' on' : '')} onClick={() => setTroop('hero')}><span class="sp-ic"><Icon k="hero" /></span><b>Lv {bt.hero.lvl}</b><i>Senapati</i></button>)}
              <span style={{ flex: 1 }} />
              {f.type === 'raid' && bt.phase === 'scout' && !bt.deployed && <button class="btn" onClick={() => startRaid(true)}>Next · {searchCost(pal)} gold</button>}
              <button class="btn" onClick={() => { if (!bt.deployed) { goHome(); return; } surrender(bt); }}>{bt.deployed ? 'End raid' : 'Go home'}</button>
            </div>
          )}
          {f.type === 'defence' && bt.phase !== 'over' && <div class="sp-troops"><span class="muted">Watching the bandits' raid · {troopsLeft(bt)} still to come</span><span style={{ flex: 1 }} /><button class="btn" onClick={() => { f.speed = f.speed > 2 ? 1.5 : 4; setFrame((x) => x + 1); }}>{f.speed > 2 ? '▶ Normal' : '▶▶ Faster'}</button></div>}
          {bt.phase === 'scout' && f.type !== 'defence' && !bt.deployed && <div class="sp-hint">Tap the grass to send in {troop === 'hero' ? 'the Senapati' : troop ? `a ${T[troop].name.toLowerCase()}` : 'troops'} — not in the red zone round the buildings. Hold to send several.</div>}
        </>
      )}
      {shown && (
        <div class="overlay"><div class="panel center sp-result">
          <h2>{shown.type === 'defence' ? (shown.stars ? `${shown.name} broke in` : `${shown.name} was beaten off!`) : shown.stars ? 'Victory!' : 'Defeat'}</h2>
          <div class="sp-stars big">{[0, 1, 2].map((k) => <i key={k} class={k < shown.stars ? 'on' : ''}>★</i>)}</div>
          <p>{shown.pct}% destroyed</p>
          <p>{shown.type === 'defence' ? 'They carried off' : 'Loot'} <b class="g">{fmt(shown.gold)} gold</b> and <b class="r">{fmt(shown.grain)} grain</b>{shown.full ? (shown.type === 'camp' ? ' — your stores are full, so the rest is still in the camp' : ' — your stores are full, so some was left behind') : ''}</p>
          <div class="row" style={{ justifyContent: 'center' }}><button class="btn primary" onClick={goHome}>Back to the village</button></div>
        </div></div>
      )}
      {toast && Date.now() - toast.at < 2200 && <div class="sp-toast">{toast.t}</div>}
    </div>
  );
}

/** little drawings of the troops for the cards */
function Icon({ k }: { k: TKind | 'hero' | 'drum' }) {
  const skin = '#c68a5e';
  const body = (shirt: string, hat: string) => <><circle cx="12" cy="6.5" r="3.2" fill={skin} /><path d="M8.6 6 Q12 1.5 15.4 6 Z" fill={hat} /><path d="M7.5 21 L8.5 11 Q12 9 15.5 11 L16.5 21 Z" fill={shirt} /></>;
  return (
    <svg viewBox="0 0 24 24" class="sp-icon" aria-hidden="true">
      {k === 'lathait' && <>{body('#9b2335', '#f08a24')}<path d="M18 2 L7 22" stroke="#7a5232" stroke-width="1.8" stroke-linecap="round" /></>}
      {k === 'archer' && <>{body('#2f7d3a', '#e3d6b0')}<path d="M18 4 Q23 12 18 20" fill="none" stroke="#7a5232" stroke-width="1.6" /><path d="M18 4 L18 20" stroke="#ddd" stroke-width=".7" /></>}
      {k === 'chor' && <><path d="M6 21 Q4 14 9 11 L15 11 Q20 14 18 21 Z" fill="#8b6a3e" /><path d="M9 11 L12 7.5 L15 11" fill="#6b4f2b" /><circle cx="12" cy="16" r="2.6" fill="#e3b341" /><text x="12" y="17.6" text-anchor="middle" font-size="4.5" font-weight="900" fill="#6b4f2b">₹</text></>}
      {k === 'hathi' && <><ellipse cx="11" cy="12" rx="7.5" ry="6" fill="#8d8c93" /><ellipse cx="5.5" cy="11" rx="3" ry="4" fill="#76757c" /><path d="M16 14 Q20 15 19.5 21" stroke="#8d8c93" stroke-width="3" fill="none" stroke-linecap="round" /><path d="M15 16 L18 17" stroke="#f4efe4" stroke-width="1.4" stroke-linecap="round" /><circle cx="14" cy="10" r="1" fill="#222" /><rect x="7" y="3" width="8" height="3" rx="1" fill="#c0392b" /></>}
      {k === 'sapper' && <><rect x="5" y="9" width="14" height="11" rx="5" fill="#6b4a2b" /><rect x="5" y="11.5" width="14" height="1.4" fill="#3d2a18" /><rect x="5" y="16" width="14" height="1.4" fill="#3d2a18" /><path d="M12 9 Q13 5 16 4" stroke="#ccc" stroke-width="1.2" fill="none" /><circle cx="16.5" cy="3.6" r="1.8" fill="#ffb347" /></>}
      {k === 'carpet' && <><path d="M2 15 Q7 11 12 15 T22 15 L21 19 Q16 15 11 19 T2 19 Z" fill="#9b2335" stroke="#e3b341" stroke-width="1" /><circle cx="12" cy="8" r="2.6" fill={skin} /><path d="M9.5 8 Q12 3.5 14.5 8 Z" fill="#f2ead7" /><path d="M9 15 L10 10.5 L14 10.5 L15 15 Z" fill="#2b5f9e" /></>}
      {k === 'hero' && <><path d="M5 22 L5 13 Q12 9 19 13 L19 22 Z" fill="#f1ede4" /><circle cx="12" cy="7" r="3.2" fill={skin} /><path d="M8.5 6.5 Q12 0.5 15.5 6.5 Z" fill="#e3b341" /><path d="M8 11 L16 11 L17 17 L7 17 Z" fill="#c9a227" /><path d="M19 3 L13 15" stroke="#e6edf3" stroke-width="1.6" stroke-linecap="round" /></>}
      {k === 'drum' && <><ellipse cx="12" cy="9" rx="8" ry="3.2" fill="#e8dcc0" stroke="#7a5232" /><path d="M4 9 L4 17 Q12 22 20 17 L20 9" fill="#9b2335" stroke="#7a5232" /><path d="M6 10 L9 18 M12 12 L12 19.5 M18 10 L15 18" stroke="#e3b341" stroke-width="1" /><path d="M16 2 L13 8" stroke="#7a5232" stroke-width="1.5" stroke-linecap="round" /></>}
    </svg>
  );
}

function Res({ kind, have, cap }: { kind: 'gold' | 'grain'; have: number; cap: number }) {
  return (
    <span class={'sp-res ' + kind} title={kind === 'gold' ? 'Gold' : 'Grain'}>
      <i class="sp-dot" /><b>{fmt(have)}</b><span class="sp-cap"><i style={{ width: `${Math.min(100, (have / Math.max(1, cap)) * 100)}%` }} /></span><em>{fmt(cap)}</em>
    </span>
  );
}

function stats(b: Bld, lvl: number) {
  const D = B[b.kind], i = Math.max(0, lvl - 1), out: string[] = [];
  out.push(`${D.hp[i] ?? D.hp[0]} hit points`);
  if (D.rate) out.push(`${D.rate[i]} ${b.kind === 'mine' ? 'gold' : 'grain'} a second, holds ${D.hold![i]}`);
  if (D.cap) out.push(`stores ${fmt(D.cap[i])}${b.kind === 'palace' ? ' of each' : ''}`);
  if (D.house) out.push(`room for ${D.house[i]}`);
  if (D.dmg && D.cat === 'defence') out.push(`${D.dmg[i]} damage every ${D.every}s · range ${D.range}${D.air && D.ground ? ' · ground and air' : D.air ? ' · air only' : ' · ground only'}`);
  if (b.kind === 'barracks') out.push(`trains: ${TROOPS.filter((k) => T[k].barracks <= lvl).map((k) => T[k].name.toLowerCase()).join(', ')}`);
  return out.join(' · ');
}
function Sheet({ b, v, now, onClose, act }: { b: Bld; v: Village; now: number; onClose(): void; act(a: string): void }) {
  const D = B[b.kind], why = canUpgrade(v, b), cost = upgradeCost(b), top = b.lvl >= levels(b.kind) || D.cat === 'obstacle' || b.kind === 'hut';
  return (
    <div class="sp-sheet">
      <div class="sp-sheet-h"><b>{D.name}</b>{D.cat !== 'obstacle' && b.kind !== 'hut' && <span>level {b.lvl || 0}{b.up && b.up.to > 0 ? ` → ${b.up.to}` : ''}</span>}<span style={{ flex: 1 }} /><button class="btn ghost" onClick={onClose}>✕</button></div>
      <p class="muted">{D.blurb}</p>
      {b.lvl > 0 && D.cat !== 'obstacle' && <p class="sp-stats">{stats(b, b.lvl)}</p>}
      {b.up && <p class="sp-stats">{b.up.to === -1 ? 'Clearing' : b.lvl ? 'Upgrading' : 'Building'} — {secs(b.up.end - now)} to go</p>}
      <div class="row sp-acts">
        {D.rate && b.lvl > 0 && <button class="btn" onClick={() => act('collect')}>Collect {fmt(stockOf(b, now))}</button>}
        {(b.kind === 'barracks' || b.kind === 'camp') && b.lvl > 0 && <button class="btn" onClick={() => act('train')}>Train troops</button>}
        {b.kind === 'akhara' && b.lvl > 0 && <button class="btn" onClick={() => act('research')}>Training ground</button>}
        {b.kind === 'pavilion' && b.lvl > 0 && <button class="btn" onClick={() => act('hero')}>Senapati</button>}
        {D.cat === 'obstacle' ? (!b.up && <button class="btn primary" onClick={() => act('clear')}>Clear · {D.cost[0]} gold</button>)
          : !top && !b.up && <button class="btn primary" disabled={!!why && why !== 'gold' && why !== 'grain'} onClick={() => act('upgrade')} title={why ? WHY[why] : ''}>Upgrade to {b.lvl + 1} · {fmt(cost)} {D.res}{D.time[b.lvl] ? ` · ${secs(D.time[b.lvl] * 1000)}` : ''}</button>}
        {why && why !== 'max' && why !== 'busy' && !top && !b.up && <span class="sp-why">{WHY[why]}</span>}
        {b.lvl > 0 && !top && b.lvl < levels(b.kind) && <span class="muted sp-next">next: {stats(b, b.lvl + 1)}</span>}
      </div>
    </div>
  );
}

function ShopPanel({ v, onClose, pick }: { v: Village; onClose(): void; pick(k: BKind): void }) {
  const [tab, setTab] = useState(0);
  return (
    <div class="overlay" onClick={onClose}><div class="panel sp-panel" onClick={(e) => e.stopPropagation()}>
      <div class="sp-sheet-h"><b>Build</b><span style={{ flex: 1 }} /><button class="btn ghost" onClick={onClose}>✕</button></div>
      <div class="row sp-tabs">{SHOP.map((s, i) => <button key={s.tab} class={'btn' + (tab === i ? ' primary' : '')} onClick={() => setTab(i)}>{s.tab}</button>)}</div>
      <div class="sp-grid">
        {SHOP[tab].kinds.map((k) => {
          const D = B[k], have = countOf(v, k), max = k === 'hut' ? 5 : allowed(v, k), why = canBuild(v, k), cost = buildCost(v, k);
          return (
            <button key={k} class={'sp-item' + (why && why !== 'gold' && why !== 'grain' ? ' locked' : '')} onClick={() => pick(k)}>
              <b>{D.name}</b>
              <span class="muted">{D.blurb}</span>
              <span>{have}/{max} built · {D.size}×{D.size}</span>
              <span class={why === 'gold' || why === 'grain' ? 'sp-short' : ''}>{cost ? `${fmt(cost)} ${D.res}` : 'free'}{D.time[0] ? ` · ${secs(D.time[0] * 1000)}` : ''}</span>
              {why && <i class="sp-why">{why === 'max' && have >= max && D.count[5] > have ? 'Upgrade the palace for more' : WHY[why]}</i>}
            </button>
          );
        })}
      </div>
    </div></div>
  );
}

function ArmyPanel({ v, now, onClose, train, untrain }: { v: Village; now: number; onClose(): void; train(k: TKind): void; untrain(i: number): void }) {
  const room = housing(v), used = armySize(v), queued = queuedSize(v);
  return (
    <div class="overlay" onClick={onClose}><div class="panel sp-panel" onClick={(e) => e.stopPropagation()}>
      <div class="sp-sheet-h"><b>Army</b><span>{used} in camp · {queued} in training · room for {room}</span><span style={{ flex: 1 }} /><button class="btn ghost" onClick={onClose}>✕</button></div>
      <div class="sp-cap wide"><i style={{ width: `${Math.min(100, (used / Math.max(1, room)) * 100)}%` }} /><i class="q" style={{ width: `${Math.min(100, (queued / Math.max(1, room)) * 100)}%` }} /></div>
      <div class="sp-grid">
        {TROOPS.map((k) => {
          const D = T[k], why = canTrain(v, k), lv = v.tl[k];
          return (
            <button key={k} class={'sp-item' + (why === 'locked' ? ' locked' : '')} onClick={() => train(k)}>
              <b><Icon k={k} /> {D.name} <i class="muted">lv {lv}</i></b>
              <span class="muted">{D.blurb}</span>
              <span>{D.cost[lv - 1]} grain · {D.house} room · {D.time}s</span>
              <span>in camp: <b>{v.army[k]}</b></span>
              {why === 'locked' && <i class="sp-why">Barracks level {D.barracks}</i>}
            </button>
          );
        })}
      </div>
      {v.queue.length > 0 && <div class="sp-queue">{v.queue.slice(0, 14).map((q, i) => <button key={i} class="sp-q" onClick={() => untrain(i)} title="Cancel"><Icon k={q.kind} />{i === 0 && <i style={{ width: `${Math.max(0, Math.min(100, (1 - (q.end - now) / q.len) * 100))}%` }} />}</button>)}{v.queue.length > 14 && <span>+{v.queue.length - 14}</span>}<span class="muted">tap one to cancel · {secs(v.queue[v.queue.length - 1].end - now)} to finish</span></div>}
      {barracksLevel(v) < 1 && <p class="sp-why">Build barracks to train troops.</p>}
    </div></div>
  );
}
function ResearchPanel({ v, now, onClose, go }: { v: Village; now: number; onClose(): void; go(k: TKind): void }) {
  return (
    <div class="overlay" onClick={onClose}><div class="panel sp-panel" onClick={(e) => e.stopPropagation()}>
      <div class="sp-sheet-h"><b>Akhara — the training ground</b><span>level {akharaLevel(v)}</span><span style={{ flex: 1 }} /><button class="btn ghost" onClick={onClose}>✕</button></div>
      {v.research && <p class="sp-stats">Training {T[v.research.kind].name.toLowerCase()}s to level {v.tl[v.research.kind] + 1} — {secs(v.research.end - now)} to go</p>}
      <div class="sp-grid">
        {TROOPS.map((k) => {
          const lv = v.tl[k], why = canResearch(v, k);
          return (
            <button key={k} class={'sp-item' + (why === 'locked' || why === 'max' ? ' locked' : '')} onClick={() => go(k)}>
              <b><Icon k={k} /> {T[k].name} <i class="muted">lv {lv}</i></b>
              {lv < 5 ? <span>to level {lv + 1}: {fmt(T[k].research[lv])} grain · {secs(T[k].researchTime[lv] * 1000)}</span> : <span>top level</span>}
              <span class="muted">{Math.round(T[k].hp[lv - 1])} hp · {T[k].dmg[lv - 1]} damage</span>
              {why && why !== 'grain' && <i class="sp-why">{why === 'palace' ? 'Upgrade the akhara first' : WHY[why]}</i>}
            </button>
          );
        })}
      </div>
    </div></div>
  );
}
function HeroPanel({ v, now, onClose, up }: { v: Village; now: number; onClose(): void; up(): void }) {
  const h = v.hero, max = HERO.hp[h.lvl - 1], hp = heroHp(v, now), why = canHeroUp(v);
  return (
    <div class="overlay" onClick={onClose}><div class="panel sp-panel" onClick={(e) => e.stopPropagation()}>
      <div class="sp-sheet-h"><b><Icon k="hero" /> The Senapati</b><span>level {h.lvl}</span><span style={{ flex: 1 }} /><button class="btn ghost" onClick={onClose}>✕</button></div>
      <p class="muted">Your general rides into every raid once his wounds allow. Tap his card to send him in; once he's in, beat the war drum to make the troops round him hit harder and heal for {HERO.drum.secs} seconds.</p>
      <div class="sp-cap wide"><i style={{ width: `${(hp / max) * 100}%`, background: '#e3b341' }} /></div>
      <p class="sp-stats">{Math.floor(hp)}/{max} hit points{hp < max ? ` · fully healed in ${secs(((max - hp) / max) * HERO.recover * 1000)}` : ''} · {HERO.dmg[h.lvl - 1]} damage a blow</p>
      {h.up ? <p class="sp-stats">Training to level {h.lvl + 1} — {secs(h.up.end - now)} to go</p>
        : h.lvl < HERO.hp.length && <div class="row"><button class="btn primary" disabled={!!why && why !== 'grain'} onClick={up}>Level {h.lvl + 1} · {fmt(HERO.cost[h.lvl])} grain · {secs(HERO.time[h.lvl] * 1000)}</button>{why && <span class="sp-why">{why === 'palace' ? 'Upgrade the palace to train him further' : WHY[why]}</span>}</div>}
    </div></div>
  );
}
function MapPanel({ v, onClose, camp, raid, reset }: { v: Village; onClose(): void; camp(i: number): void; raid(): void; reset(): void }) {
  const [sure, setSure] = useState(false);
  const open = (i: number) => i === 0 || (v.camp.stars[i - 1] ?? 0) > 0;
  const total = v.camp.stars.reduce((a, b) => a + (b ?? 0), 0), p = palaceLevel(v);
  return (
    <div class="overlay" onClick={onClose}><div class="panel sp-panel" onClick={(e) => e.stopPropagation()}>
      <div class="sp-sheet-h"><b>Raid</b><span>army {armySize(v)}/{housing(v)}{hasPavilion(v) ? ' + the Senapati' : ''}</span><span style={{ flex: 1 }} /><button class="btn ghost" onClick={onClose}>✕</button></div>
      <button class="btn primary big sp-find" onClick={raid}>Find a village to raid · {searchCost(p)} gold</button>
      <h3 class="sp-h3">Bandit camps <span class="muted">{total}/{CAMPS.length * 3} ★</span></h3>
      <div class="sp-camps">
        {CAMPS.map((c, i) => {
          const s = v.camp.stars[i] ?? 0, left = v.camp.left[i] ?? c.loot;
          return (
            <button key={i} class={'sp-camp' + (open(i) ? '' : ' locked') + (s ? ' done' : '')} disabled={!open(i)} onClick={() => camp(i)}>
              <b>{i + 1}. {c.name}</b>
              <span class="sp-stars">{[0, 1, 2].map((k) => <i key={k} class={k < s ? 'on' : ''}>★</i>)}</span>
              <span class="muted">palace {c.p} · loot left <i class="g">{fmt(left.gold)}</i> <i class="r">{fmt(left.grain)}</i></span>
            </button>
          );
        })}
      </div>
      <div class="row sp-reset">{sure ? <><span class="sp-why">Pull down the whole village and start again from nothing?</span><button class="btn" onClick={() => setSure(false)}>Keep it</button><button class="btn danger" onClick={reset}>Start over</button></> : <button class="btn ghost" onClick={() => setSure(true)}>Start a new village…</button>}</div>
    </div></div>
  );
}
function LogPanel({ v, onClose }: { v: Village; onClose(): void }) {
  return (
    <div class="overlay" onClick={onClose}><div class="panel sp-panel" onClick={(e) => e.stopPropagation()}>
      <div class="sp-sheet-h"><b>Raids on your village</b><span style={{ flex: 1 }} /><button class="btn ghost" onClick={onClose}>✕</button></div>
      {v.log.map((d, i) => (
        <div key={i} class="sp-log"><b>{d.who}</b><span class="sp-stars">{[0, 1, 2].map((k) => <i key={k} class={k < d.stars ? 'on' : ''}>★</i>)}</span><span>{d.pct}% · took <i class="g">{fmt(d.gold)}</i> <i class="r">{fmt(d.grain)}</i></span><span class="muted">{new Date(d.at).toLocaleString()}</span></div>
      ))}
    </div></div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: Senapati,
  rules: `## Goal
Build up your village, train an army, and raid the bandit camps and rival villages for their gold and grain. Twenty-five bandit camps stand between you and the south; each gives up its loot only once.

## Your village
* **Gold mines** dig gold and **grain fields** grow grain — tap them to collect. **Treasuries** and **granaries** store what you collect; the **palace** holds a little of each.
* **Builders** put up and upgrade buildings, one job each. Buy more huts to work on more at once.
* Upgrading the **palace** unlocks more buildings and higher levels.
* Everything runs on the clock, even while the game is closed.

## Army
Train troops in the **barracks** with grain; they wait in the **army camps**. Each barracks level opens a new kind:
* **Lathait** — tough fighters who charge the nearest building.
* **Archer** — shoot over walls from a distance.
* **Chor** — thieves who go for mines, fields and stores, and steal double.
* **War elephant** — slow and huge; goes for the defences.
* **Sapper** — blows open the nearest wall, and himself with it.
* **Flying carpet** — floats over walls and bombs the defences. Only archer towers, fire towers and sky bows can hit it.

The **akhara** makes each kind stronger. The **Senapati** — your general, from his pavilion — rides in once a raid and can beat the war drum to rally the troops round him.

## Raids
Tap the grass to send troops in, anywhere outside the red zone round the buildings; hold to send several. Once landed, troops choose their own targets. You have three minutes.
* ★ for destroying half the village, ★ for the palace, ★ for everything.
* Loot comes out of the stores as they are broken.

## Defence
Now and then bandits raid you. Cannons, archer towers, mortars, the sky bow and fire towers fight on their own; walls slow the attackers down and hidden traps surprise them. Watch the fight, or just hear how it went.

## Controls
Drag to look around, pinch or scroll to zoom. Tap a building to see it; drag a selected building to move it.`,
};
export default game;
