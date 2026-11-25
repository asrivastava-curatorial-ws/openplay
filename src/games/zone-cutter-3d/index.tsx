import { useEffect, useRef, useState } from 'preact/hooks';
import * as THREE from 'three';
import type { ComponentGame, GameProps } from '../../core/types';
import { rng } from '../../core/rng';
import { swipe } from '../../kits/arcade';

const GW = 56, GH = 38, BORDER = 2, GOAL = 0.75;
const LAND = 1, SEA = 0, TRAIL = 2;
interface Ball { x: number; y: number; vx: number; vy: number; land: boolean }

function ZoneCutter({ seed, sfx, onEnd }: GameProps) {
  const mount = useRef<HTMLDivElement>(null);
  const [hud, setHud] = useState({ pct: 0, level: 1, lives: 3, score: 0, msg: 'Cut off the sea — avoid the balls' });
  const ctl = useRef<{ dir(d: string): void } | null>(null);
  useEffect(() => {
    const el = mount.current!;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch { setHud((h) => ({ ...h, msg: 'This game needs 3D graphics (WebGL).' })); return; }
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setClearColor(0x0d1117);
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 0.1, 300);
    scene.add(new THREE.HemisphereLight(0xdde8ff, 0x101820, 1.5));
    const sun = new THREE.DirectionalLight(0xffffff, 1.3); sun.position.set(-20, 40, 25); scene.add(sun);
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(GW, GH), new THREE.MeshStandardMaterial({ color: 0x0b2a4a, roughness: 0.25, metalness: 0.3 }));
    sea.rotation.x = -Math.PI / 2; sea.position.set(GW / 2 - 0.5, 0, GH / 2 - 0.5); scene.add(sea);
    const box = new THREE.BoxGeometry(1, 1, 1);
    const landMesh = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ color: 0x2f81f7, roughness: 0.55 }), GW * GH);
    const trailMesh = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ color: 0xe3b341, emissive: 0x5a3d00 }), GW * GH);
    scene.add(landMesh, trailMesh);
    const ballGeo = new THREE.SphereGeometry(0.85, 20, 14), ballMat = new THREE.MeshStandardMaterial({ color: 0xe5534b, roughness: 0.25, metalness: 0.2 }), eaterMat = new THREE.MeshStandardMaterial({ color: 0xdb61a2, roughness: 0.3 });
    const player = new THREE.Mesh(new THREE.OctahedronGeometry(0.9), new THREE.MeshStandardMaterial({ color: 0x3fb950, emissive: 0x0f5a24 }));
    scene.add(player);
    const ballMeshes: THREE.Mesh[] = [];
    const f = rng({ seed }).f;
    const st = { grid: new Uint8Array(GW * GH), level: 1, lives: 3, score: 0, px: 0, py: 0, dir: [0, 0] as [number, number], want: [0, 0] as [number, number], t: 0, balls: [] as Ball[], trail: [] as number[], dying: 0, over: false, step: 1 / 13, prev: [0, 0] };
    const idx = (x: number, y: number) => y * GW + x;
    const pct = () => { let n = 0, tot = 0; for (let y = BORDER; y < GH - BORDER; y++) for (let x = BORDER; x < GW - BORDER; x++) { tot++; if (st.grid[idx(x, y)] === LAND) n++; } return n / tot; };
    const rebuild = () => {
      const m = new THREE.Matrix4(); let a = 0, b = 0;
      for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
        const v = st.grid[idx(x, y)];
        if (v === LAND) { m.makeScale(1, 0.8, 1).setPosition(x, 0.4, y); landMesh.setMatrixAt(a++, m); }
        if (v === TRAIL) { m.makeScale(0.7, 0.18, 0.7).setPosition(x, 0.09, y); trailMesh.setMatrixAt(b++, m); }
      }
      landMesh.count = a; trailMesh.count = b; landMesh.instanceMatrix.needsUpdate = true; trailMesh.instanceMatrix.needsUpdate = true;
    };
    const startLevel = () => {
      st.grid.fill(SEA);
      for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (x < BORDER || y < BORDER || x >= GW - BORDER || y >= GH - BORDER) st.grid[idx(x, y)] = LAND;
      st.px = Math.floor(GW / 2); st.py = 0; st.prev = [st.px, st.py]; st.dir = [0, 0]; st.want = [0, 0]; st.trail = [];
      st.balls = [];
      for (let k = 0; k < 1 + st.level; k++) st.balls.push({ x: 8 + f() * (GW - 16), y: 8 + f() * (GH - 16), vx: (f() < 0.5 ? -1 : 1) * (6 + st.level * 0.5), vy: (f() < 0.5 ? -1 : 1) * (6 + st.level * 0.5), land: false });
      if (st.level >= 3) st.balls.push({ x: 0.5, y: GH - 1.5, vx: 5, vy: -5, land: true });
      while (ballMeshes.length < st.balls.length) { const mm = new THREE.Mesh(ballGeo, ballMat); scene.add(mm); ballMeshes.push(mm); }
      ballMeshes.forEach((mm, i) => { mm.visible = i < st.balls.length; mm.material = st.balls[i]?.land ? eaterMat : ballMat; });
      rebuild();
      const lv = st.level;
      setHud((h) => ({ ...h, pct: 0, level: st.level, lives: st.lives, msg: `Level ${lv} — claim ${Math.round(GOAL * 100)}%` }));
      setTimeout(() => setHud((h) => (h.msg.startsWith(`Level ${lv}`) ? { ...h, msg: '' } : h)), 2000);
    };
    startLevel();
    const die = () => {
      st.lives--; sfx.play('boom', 0.6); st.dying = 1;
      for (const i of st.trail) st.grid[i] = SEA;
      st.trail = []; rebuild();
      if (st.lives <= 0) { st.over = true; setHud((h) => ({ ...h, lives: 0, msg: 'Game over' })); setTimeout(() => onEnd({ score: st.score, text: `Score ${st.score} · reached level ${st.level}` }), 1500); }
      else setHud((h) => ({ ...h, lives: st.lives, msg: 'Caught!' }));
      // back to the nearest land
      let best = 0, bd = Infinity;
      for (let i = 0; i < GW * GH; i++) if (st.grid[i] === LAND) { const d = Math.abs((i % GW) - st.px) + Math.abs(Math.floor(i / GW) - st.py); if (d < bd) { bd = d; best = i; } }
      st.px = best % GW; st.py = Math.floor(best / GW); st.prev = [st.px, st.py]; st.dir = [0, 0]; st.want = [0, 0];
    };
    const close = () => {
      // trail becomes land; every sea region without a ball is filled
      for (const i of st.trail) st.grid[i] = LAND;
      const reach = new Uint8Array(GW * GH), q: number[] = [];
      for (const b of st.balls) if (!b.land) { const i = idx(Math.floor(b.x + 0.5), Math.floor(b.y + 0.5)); if (st.grid[i] === SEA && !reach[i]) { reach[i] = 1; q.push(i); } }
      while (q.length) { const i = q.pop()!, x = i % GW, y = Math.floor(i / GW); for (const j of [x > 0 ? i - 1 : -1, x < GW - 1 ? i + 1 : -1, i - GW, i + GW]) if (j >= 0 && j < GW * GH && st.grid[j] === SEA && !reach[j]) { reach[j] = 1; q.push(j); } }
      let gained = st.trail.length;
      for (let i = 0; i < GW * GH; i++) if (st.grid[i] === SEA && !reach[i]) { st.grid[i] = LAND; gained++; }
      st.trail = [];
      st.score += gained * st.level;
      sfx.play(gained > 60 ? 'chime' : 'place', 0.6);
      rebuild();
      const p = pct();
      setHud((h) => ({ ...h, pct: p, score: st.score }));
      if (p >= GOAL) { st.score += Math.round((p - GOAL) * 4000) + 500 * st.level; st.level++; sfx.play('win', 0.6); startLevel(); setHud((h) => ({ ...h, score: st.score })); }
    };
    const move = () => {
      const onLand = st.grid[idx(st.px, st.py)] === LAND;
      let [dx, dy] = st.want;
      if (!onLand && dx === -st.dir[0] && dy === -st.dir[1] && (dx || dy)) [dx, dy] = st.dir; // no turning back onto the trail
      st.dir = [dx, dy];
      if (!dx && !dy) return;
      const nx = st.px + dx, ny = st.py + dy;
      if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) { st.want = [0, 0]; return; }
      const v = st.grid[idx(nx, ny)];
      if (v === TRAIL) { die(); return; }
      st.prev = [st.px, st.py]; st.px = nx; st.py = ny;
      if (v === SEA) { st.grid[idx(nx, ny)] = TRAIL; st.trail.push(idx(nx, ny)); rebuild(); }
      else if (st.trail.length) { close(); st.want = [0, 0]; }
      else if (onLand) { /* keep sliding along the land while the key is held */ }
    };
    const resize = () => { const w = el.clientWidth || 300, h = el.clientHeight || 300; renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px'; camera.aspect = w / h; camera.fov = w < h ? 62 : 40; camera.updateProjectionMatrix(); };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();
    const D: Record<string, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    ctl.current = { dir: (d) => { if (D[d]) st.want = D[d]; } };
    const offSwipe = swipe(renderer.domElement, (d) => { if (d === 'tap') st.want = [0, 0]; else st.want = D[d]; }, 18);
    const held = new Set<string>();
    const map: Record<string, string> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
    const kd = (e: KeyboardEvent) => { const d = map[e.key]; if (d) { held.add(d); st.want = D[d]; e.preventDefault(); } };
    const ku = (e: KeyboardEvent) => { const d = map[e.key]; if (!d) return; held.delete(d); if (st.grid[idx(st.px, st.py)] === LAND && !held.size) st.want = [0, 0]; };
    addEventListener('keydown', kd); addEventListener('keyup', ku);
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (document.hidden) return;
      if (!st.over) {
        if (st.dying > 0) st.dying -= dt;
        else { st.t += dt; while (st.t >= st.step) { st.t -= st.step; move(); } }
        for (const b of st.balls) {
          const nx = b.x + b.vx * dt, ny = b.y + b.vy * dt;
          const blocked = (x: number, y: number) => { const gx = Math.floor(x + 0.5), gy = Math.floor(y + 0.5); if (gx < 0 || gy < 0 || gx >= GW || gy >= GH) return true; const v = st.grid[idx(gx, gy)]; return b.land ? v !== LAND : v === LAND; };
          if (blocked(nx, b.y)) b.vx = -b.vx; else b.x = nx;
          if (blocked(b.x, ny)) b.vy = -b.vy; else b.y = ny;
          if (st.dying <= 0) {
            const gx = Math.floor(b.x + 0.5), gy = Math.floor(b.y + 0.5);
            const touchTrail = !b.land && st.trail.some((i) => Math.abs((i % GW) - b.x) < 0.9 && Math.abs(Math.floor(i / GW) - b.y) < 0.9);
            const touchPlayer = Math.abs(gx - st.px) < 1 && Math.abs(gy - st.py) < 1 && (b.land || st.grid[idx(st.px, st.py)] !== LAND);
            if (touchTrail || touchPlayer) die();
          }
        }
      }
      st.balls.forEach((b, i) => { const mm = ballMeshes[i]; mm.position.set(b.x, b.land ? 1.65 : 0.85 + Math.abs(Math.sin(now / 160 + i)) * 0.45, b.y); });
      const k = Math.min(1, st.t / st.step);
      player.position.set(st.prev[0] + (st.px - st.prev[0]) * k, st.grid[idx(st.px, st.py)] === LAND ? 1.4 : 0.7, st.prev[1] + (st.py - st.prev[1]) * k);
      player.rotation.y = now / 250; player.visible = st.dying <= 0 || Math.floor(now / 90) % 2 === 0;
      const portrait = camera.aspect < 1; camera.position.set(GW / 2 - 0.5, portrait ? GH * 1.9 : GH * 0.95, GH / 2 + (portrait ? GH * 1.2 : GH * 0.78)); camera.lookAt(GW / 2 - 0.5, 0, GH / 2 + 1.5);
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); offSwipe(); removeEventListener('keydown', kd); removeEventListener('keyup', ku); renderer.dispose(); el.removeChild(renderer.domElement); };
  }, [seed]);
  return (
    <>
      <div class="cg-hud"><span>Claimed <b>{Math.round(hud.pct * 100)}%</b> / {Math.round(GOAL * 100)}%</span><span>Level <b>{hud.level}</b></span><span>Lives <b>{hud.lives}</b></span><span>Score <b>{hud.score}</b></span></div>
      <div class="cg-center" style={{ padding: 0, position: 'relative' }}>
        <div ref={mount} style={{ width: '100%', height: '100%', minHeight: '300px' }} />
        {hud.msg && <div class="t2048-msg" style={{ bottom: '10%' }}>{hud.msg}</div>}
      </div>
      <div class="pad">{(['left', 'up', 'down', 'right'] as const).map((d) => <button key={d} class="btn" aria-label={d} onPointerDown={(e) => { e.preventDefault(); ctl.current?.dir(d); }}>{{ left: '◀', up: '▲', down: '▼', right: '▶' }[d]}</button>)}</div>
    </>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: ZoneCutter,
  rules: `## Goal
Claim at least 75% of the field to finish a level.

## How to play
Leave the blue land and cut across the dark sea — you leave a gold trail. Get back to land and the trail closes off the sea: every part of the sea without a ball in it becomes land.

## Watch out
If a red ball touches your trail or you while you are at sea, you lose a life. From level 3 a pink ball rolls along the land too. You cannot turn straight back onto your own trail.

**Controls:** arrow keys or WASD (hold to move along the land), swipes or the buttons; tap to stop on land.`,
};
export default game;
