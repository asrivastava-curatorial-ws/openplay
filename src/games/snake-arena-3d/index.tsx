import { useEffect, useRef, useState } from 'preact/hooks';
import * as THREE from 'three';
import type { ComponentGame, GameProps } from '../../core/types';
import { rng } from '../../core/rng';
import { swipe } from '../../kits/arcade';

const G = 22; // arena size in cells
type V = [number, number];
const DIRS: Record<string, V> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/** obstacle layouts per level (cells), drawn from simple shapes */
function walls(level: number, f: () => number): Set<number> {
  const w = new Set<number>(), put = (x: number, y: number) => { if (x > 0 && y > 0 && x < G - 1 && y < G - 1) w.add(y * G + x); };
  for (let i = 0; i < G; i++) { w.add(i); w.add((G - 1) * G + i); w.add(i * G); w.add(i * G + G - 1); }
  const k = (level - 1) % 6;
  if (k === 1) for (let i = 5; i < G - 5; i++) { put(i, 7); put(i, G - 8); }
  if (k === 2) for (let i = 4; i < G - 4; i++) if (i < 9 || i > 12) { put(i, G / 2); put(G / 2, i); }
  if (k === 3) for (let y = 3; y < G - 3; y += 4) for (let x = 3; x < G - 3; x += 4) { put(x, y); put(x + 1, y); put(x, y + 1); put(x + 1, y + 1); }
  if (k === 4) for (let i = 3; i < G - 3; i++) { if (i % 6 < 4) { put(5, i); put(G - 6, i); } if (i > 6 && i < G - 7) put(i, 4); }
  if (k === 5) for (let n = 0; n < 26 + level; n++) { const x = 2 + Math.floor(f() * (G - 4)), y = 2 + Math.floor(f() * (G - 4)); if (Math.abs(x - G / 2) > 2 || Math.abs(y - G / 2) > 3) put(x, y); }
  if (k === 0 && level > 1) for (let i = 6; i < G - 6; i++) { put(i, 6); put(i, G - 7); put(6, i); put(G - 7, i); }
  return w;
}

function SnakeArena({ seed, sfx, onEnd }: GameProps) {
  const mount = useRef<HTMLDivElement>(null);
  const [hud, setHud] = useState({ score: 0, level: 1, lives: 3, need: 8, msg: 'Swipe or use the arrow keys' });
  const ctl = useRef<{ turn(d: string): void; pause(): void } | null>(null);
  useEffect(() => {
    const el = mount.current!;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch { setHud((h) => ({ ...h, msg: 'This game needs 3D graphics (WebGL).' })); return; }
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setClearColor(0x0d1117);
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
    scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x223322, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(-8, 20, 10); scene.add(sun);
    const floorTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!; for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { g.fillStyle = (x + y) % 2 ? '#1d3b2a' : '#21452f'; g.fillRect((x * 512) / G, (y * 512) / G, 512 / G + 1, 512 / G + 1); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(G, G), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(G / 2 - 0.5, 0, G / 2 - 0.5); scene.add(floor);
    const wallGeo = new THREE.BoxGeometry(1, 0.9, 1), wallMat = new THREE.MeshStandardMaterial({ color: 0x8b6b4a, roughness: 0.8 });
    const segGeo = new THREE.SphereGeometry(0.46, 18, 12), bodyMat = new THREE.MeshStandardMaterial({ color: 0x3fb950, roughness: 0.4 }), headMat = new THREE.MeshStandardMaterial({ color: 0x2ea043, roughness: 0.3 });
    const eyeGeo = new THREE.SphereGeometry(0.1, 8, 6), eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff }), pupilMat = new THREE.MeshStandardMaterial({ color: 0x111111 });
    const apple = new THREE.Group();
    apple.add(new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 12), new THREE.MeshStandardMaterial({ color: 0xe5534b, roughness: 0.35 })));
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshStandardMaterial({ color: 0x3fb950 })); leaf.scale.set(1.6, 0.4, 0.8); leaf.position.set(0.12, 0.38, 0); apple.add(leaf);
    scene.add(apple);
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.42), new THREE.MeshStandardMaterial({ color: 0xe3b341, emissive: 0x6b4a00, roughness: 0.2, metalness: 0.4 })); scene.add(star);
    const portal = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.1, 10, 24), new THREE.MeshStandardMaterial({ color: 0xa371f7, emissive: 0x4a1d9e })); scene.add(portal);
    let wallMesh: THREE.InstancedMesh | null = null;
    const head = new THREE.Group(); const hm = new THREE.Mesh(segGeo, headMat); hm.scale.setScalar(1.12); head.add(hm);
    for (const sx of [-0.2, 0.2]) { const e = new THREE.Mesh(eyeGeo, eyeMat); e.position.set(sx, 0.22, -0.32); head.add(e); const p = new THREE.Mesh(eyeGeo, pupilMat); p.scale.setScalar(0.55); p.position.set(sx, 0.24, -0.4); head.add(p); }
    scene.add(head);
    const body: THREE.Mesh[] = [];
    const f = rng({ seed }).f;
    const st = { level: 1, lives: 3, score: 0, snake: [] as V[], prev: [] as V[], dir: [0, -1] as V, queue: [] as V[], grow: 0, food: [0, 0] as V, bonus: null as null | { at: V; t: number }, eaten: 0, need: 8, walls: new Set<number>(), t: 0, step: 0.16, dead: 0, over: false, paused: false, portal: null as V | null };
    const free = (): V => { for (;;) { const x = 1 + Math.floor(f() * (G - 2)), y = 1 + Math.floor(f() * (G - 2)); if (!st.walls.has(y * G + x) && !st.snake.some(([a, b]) => a === x && b === y)) return [x, y]; } };
    const startLevel = () => {
      st.walls = walls(st.level, f);
      if (wallMesh) scene.remove(wallMesh);
      wallMesh = new THREE.InstancedMesh(wallGeo, wallMat, st.walls.size);
      let k = 0; const m = new THREE.Matrix4();
      for (const i of st.walls) { m.makeTranslation(i % G, 0.45, Math.floor(i / G)); wallMesh.setMatrixAt(k++, m); }
      scene.add(wallMesh);
      st.snake = [[G / 2, G / 2 + 3], [G / 2, G / 2 + 4], [G / 2, G / 2 + 5]]; st.prev = st.snake.map((p) => [...p] as V);
      st.dir = [0, -1]; st.queue = []; st.grow = 0; st.eaten = 0; st.need = 6 + st.level * 2; st.portal = null; st.bonus = null;
      st.step = Math.max(0.07, 0.17 - st.level * 0.01);
      st.food = free();
      const lv = st.level;
      setHud({ score: st.score, level: st.level, lives: st.lives, need: st.need, msg: `Level ${lv}` });
      setTimeout(() => setHud((h) => (h.msg === `Level ${lv}` ? { ...h, msg: '' } : h)), 1600);
    };
    startLevel();
    const turn = (d: string) => {
      const v = DIRS[d], last = st.queue.length ? st.queue[st.queue.length - 1] : st.dir;
      if (!v || (v[0] === -last[0] && v[1] === -last[1]) || (v[0] === last[0] && v[1] === last[1])) return;
      if (st.queue.length < 2) st.queue.push(v);
    };
    ctl.current = { turn, pause: () => { st.paused = !st.paused; setHud((h) => ({ ...h, msg: st.paused ? 'Paused' : '' })); } };
    const die = () => {
      st.lives--; sfx.play('boom', 0.6); st.dead = 1.2;
      if (st.lives <= 0) { st.over = true; setHud((h) => ({ ...h, lives: 0, msg: 'Game over' })); setTimeout(() => onEnd({ score: st.score, text: `Score ${st.score} · reached level ${st.level}` }), 1500); }
      else setHud((h) => ({ ...h, lives: st.lives, msg: 'Ouch!' }));
    };
    const tick = () => {
      if (st.queue.length) st.dir = st.queue.shift()!;
      st.prev = st.snake.map((p) => [...p] as V);
      const [hx, hy] = st.snake[0], nx = hx + st.dir[0], ny = hy + st.dir[1];
      if (st.portal && nx === st.portal[0] && ny === st.portal[1]) { st.level++; st.score += 200; sfx.play('win', 0.6); startLevel(); return; }
      if (st.walls.has(ny * G + nx) || st.snake.slice(0, -1).some(([a, b]) => a === nx && b === ny)) { die(); return; }
      st.snake.unshift([nx, ny]);
      if (st.grow > 0) { st.grow--; st.prev.push(st.prev[st.prev.length - 1]); } else st.snake.pop();
      if (nx === st.food[0] && ny === st.food[1]) {
        st.grow += 2; st.eaten++; st.score += 10 * st.level; sfx.play('pop', 0.5);
        if (st.eaten >= st.need && !st.portal) { st.portal = free(); sfx.play('chime', 0.6); setHud((h) => ({ ...h, msg: 'The portal is open!' })); }
        st.food = free();
        if (!st.bonus && f() < 0.3) st.bonus = { at: free(), t: 7 };
      }
      if (st.bonus && nx === st.bonus.at[0] && ny === st.bonus.at[1]) { st.score += 50 * st.level; st.bonus = null; sfx.play('coin', 0.6); }
      setHud((h) => ({ ...h, score: st.score, need: Math.max(0, st.need - st.eaten) }));
    };
    const resize = () => { const w = el.clientWidth || 300, h = el.clientHeight || 300; renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px'; camera.aspect = w / h; camera.updateProjectionMatrix(); };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();
    const offSwipe = swipe(renderer.domElement, (d) => { if (d !== 'tap') turn(d); }, 20);
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (document.hidden) return;
      if (!st.over && !st.paused) {
        if (st.dead > 0) { st.dead -= dt; if (st.dead <= 0) startLevel(); }
        else { st.t += dt; while (st.t >= st.step) { st.t -= st.step; tick(); } }
        if (st.bonus) { st.bonus.t -= dt; if (st.bonus.t <= 0) st.bonus = null; }
      }
      // draw: segments slide between their previous and current cells
      const k = st.dead > 0 ? 1 : Math.min(1, st.t / st.step);
      while (body.length < st.snake.length - 1) { const m = new THREE.Mesh(segGeo, bodyMat); scene.add(m); body.push(m); }
      while (body.length > st.snake.length - 1) scene.remove(body.pop()!);
      st.snake.forEach(([x, y], i) => {
        const [px, py] = st.prev[i] || [x, y], ix = px + (x - px) * k, iy = py + (y - py) * k;
        const o = i === 0 ? head : body[i - 1];
        o.position.set(ix, 0.46 + (st.dead > 0 ? Math.sin(now / 60) * 0.05 : 0), iy);
        if (i > 0) o.scale.setScalar(1 - Math.min(0.35, i * 0.012));
      });
      head.rotation.y = Math.atan2(-st.dir[0], -st.dir[1]);
      apple.position.set(st.food[0], 0.42 + Math.sin(now / 300) * 0.06, st.food[1]); apple.rotation.y = now / 900;
      star.visible = !!st.bonus; if (st.bonus) { star.position.set(st.bonus.at[0], 0.6, st.bonus.at[1]); star.rotation.y = now / 300; }
      portal.visible = !!st.portal; if (st.portal) { portal.position.set(st.portal[0], 0.55, st.portal[1]); portal.rotation.y = now / 400; }
      const [hx, hy] = st.snake[0] || [G / 2, G / 2];
      camera.position.set(G / 2 - 0.5 + (hx - G / 2) * 0.25, G * 1.05, G / 2 + G * 0.62 + (hy - G / 2) * 0.2);
      camera.lookAt(G / 2 - 0.5 + (hx - G / 2) * 0.25, 0, G / 2 - 0.5 + (hy - G / 2) * 0.15);
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);
    const kd = (e: KeyboardEvent) => {
      const m: Record<string, string> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
      if (m[e.key]) { turn(m[e.key]); e.preventDefault(); }
      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') ctl.current?.pause();
    };
    addEventListener('keydown', kd);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); offSwipe(); removeEventListener('keydown', kd); renderer.dispose(); floorTex.dispose(); el.removeChild(renderer.domElement); };
  }, [seed]);
  return (
    <>
      <div class="cg-hud"><span>Score <b>{hud.score}</b></span><span>Level <b>{hud.level}</b></span><span>Lives <b>{hud.lives}</b></span><span>{hud.need > 0 ? <>Apples to portal <b>{hud.need}</b></> : <b>Find the portal!</b>}</span></div>
      <div class="cg-center" style={{ padding: 0, position: 'relative' }}>
        <div ref={mount} style={{ width: '100%', height: '100%', minHeight: '300px' }} />
        {hud.msg && <div class="t2048-msg" style={{ bottom: '12%' }}>{hud.msg}</div>}
      </div>
      <div class="pad">
        {(['left', 'up', 'down', 'right'] as const).map((d) => <button key={d} class="btn" aria-label={d} onPointerDown={(e) => { e.preventDefault(); ctl.current?.turn(d); }}>{{ left: '◀', up: '▲', down: '▼', right: '▶' }[d]}</button>)}
        <button class="btn" onClick={() => ctl.current?.pause()}>Pause</button>
      </div>
    </>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: SnakeArena,
  rules: `## Goal
Guide the snake around the 3D arena, eat apples to grow, and reach the portal that opens when enough apples are eaten. Each level adds new walls and more speed.

## Controls
Arrow keys or WASD, swipes, or the buttons. **P** pauses.

## Watch out
Hitting a wall or your own tail costs a life. Golden stars appear now and then for bonus points — grab them before they fade.`,
};
export default game;
