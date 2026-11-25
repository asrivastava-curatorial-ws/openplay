import { useEffect, useRef, useState } from 'preact/hooks';
import * as THREE from 'three';
import type { ComponentGame, GameProps } from '../../core/types';
import { rng } from '../../core/rng';
import { swipe } from '../../kits/arcade';

const LANE = 2.2, FAR = -140;
type Kind = 'cart' | 'bar' | 'cloth' | 'cow' | 'coin';
interface Obj { kind: Kind; lane: number; z: number; mesh: THREE.Object3D; taken?: boolean }

function BazaarDash({ seed, sfx, onEnd }: GameProps) {
  const mount = useRef<HTMLDivElement>(null);
  const [hud, setHud] = useState({ score: 0, coins: 0, msg: 'Swipe or use the arrows · ↑ jump · ↓ slide' });
  const ctl = useRef<((d: string) => void) | null>(null);
  useEffect(() => {
    const el = mount.current!;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch { setHud((h) => ({ ...h, msg: 'This game needs 3D graphics (WebGL).' })); return; }
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setClearColor(0xf2b880);
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xf2b880, 40, 130);
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
    scene.add(new THREE.HemisphereLight(0xfff1d6, 0x6b4a2b, 1.8));
    const sun = new THREE.DirectionalLight(0xffffff, 1.2); sun.position.set(6, 12, 8); scene.add(sun);
    const mat = (c: number, e = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, emissive: e });
    const box = (w: number, h: number, d: number, m: THREE.Material) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    // street
    const road = new THREE.Mesh(new THREE.PlaneGeometry(9, 400), mat(0x9c8566)); road.rotation.x = -Math.PI / 2; road.position.z = -150; scene.add(road);
    for (const x of [-LANE * 1.5, LANE * 1.5]) { const kerb = box(0.3, 0.2, 400, mat(0x6b5a45)); kerb.position.set(x * 1.0, 0.1, -150); scene.add(kerb); }
    // runner
    const runner = new THREE.Group();
    const skin = mat(0xc68642), kurta = mat(0x1f6feb), pants = mat(0xf5f5f5);
    const torso = box(0.8, 1, 0.45, kurta); torso.position.y = 1.55; runner.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), skin); head.position.y = 2.35; runner.add(head);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.33, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xe5534b)); cap.position.y = 2.4; runner.add(cap);
    const legs: THREE.Mesh[] = [], arms: THREE.Mesh[] = [];
    for (const sx of [-0.2, 0.2]) {
      const leg = box(0.26, 1, 0.26, pants); leg.geometry.translate(0, -0.5, 0); leg.position.set(sx, 1.05, 0); runner.add(leg); legs.push(leg);
      const arm = box(0.2, 0.8, 0.2, skin); arm.geometry.translate(0, -0.4, 0); arm.position.set(sx * 2.4, 2, 0); runner.add(arm); arms.push(arm);
    }
    scene.add(runner);
    // market stalls on both sides, recycled as we run
    const canopy = [0xe5534b, 0xe3b341, 0x3fb950, 0x4493f8, 0xdb61a2, 0xf0883e].map((c) => mat(c));
    const wood = mat(0x8d6e63), goods = [0xffb300, 0x8bc34a, 0xd32f2f, 0xffffff, 0x795548].map((c) => mat(c));
    const stalls: THREE.Group[] = [];
    const f = rng({ seed }).f;
    for (let k = 0; k < 28; k++) {
      const g = new THREE.Group(), side = k % 2 ? 1 : -1;
      const counter = box(3, 1, 2.2, wood); counter.position.y = 0.5; g.add(counter);
      for (let j = 0; j < 5; j++) { const item = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), goods[Math.floor(f() * goods.length)]); item.position.set(-1.1 + j * 0.55, 1.15, 0.3 - (j % 2) * 0.5); g.add(item); }
      for (const px of [-1.4, 1.4]) { const pole = box(0.12, 3.2, 0.12, wood); pole.position.set(px, 1.6, 1); g.add(pole); }
      const roof = box(3.4, 0.12, 2.8, canopy[k % canopy.length]); roof.position.y = 3.2; roof.rotation.x = side * 0.0; roof.rotation.z = 0; g.add(roof);
      const flap = box(3.4, 0.5, 0.06, canopy[(k + 2) % canopy.length]); flap.position.set(0, 2.95, 1.4); g.add(flap);
      g.position.set(side * 7.2, 0, -k * 5); g.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      scene.add(g); stalls.push(g);
    }
    // obstacles and coins
    const objs: Obj[] = [];
    const coinGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.1, 20), coinMat = mat(0xffd54f, 0x5a4000);
    const make = (kind: Kind): THREE.Object3D => {
      const g = new THREE.Group();
      if (kind === 'cart') { const b = box(1.8, 1.2, 2.6, mat(0xa1662f)); b.position.y = 1.1; g.add(b); const top = box(1.9, 0.5, 2.7, mat(0x43a047)); top.position.y = 1.95; g.add(top); for (const z of [-0.8, 0.8]) for (const x of [-0.95, 0.95]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 14), mat(0x3e2723)); w.rotation.z = Math.PI / 2; w.position.set(x, 0.42, z); g.add(w); } }
      if (kind === 'bar') { const b = box(1.9, 0.35, 0.3, mat(0xe5534b)); b.position.y = 0.55; g.add(b); for (const x of [-0.9, 0.9]) { const p = box(0.15, 0.7, 0.15, mat(0xf5f5f5)); p.position.set(x, 0.35, 0); g.add(p); } }
      if (kind === 'cloth') { const c = box(2, 1.6, 0.06, mat(0xdb61a2)); c.position.y = 2.6; g.add(c); for (const x of [-1, 1]) { const p = box(0.1, 3.5, 0.1, mat(0x5d4037)); p.position.set(x, 1.75, 0); g.add(p); } }
      if (kind === 'cow') { const b = box(1.1, 1.1, 2.2, mat(0xf5f5f5)); b.position.y = 1.2; g.add(b); const hd = box(0.7, 0.7, 0.8, mat(0xeeeeee)); hd.position.set(0, 1.6, 1.4); g.add(hd); for (const x of [-0.3, 0.3]) { const horn = box(0.1, 0.4, 0.1, mat(0x8d6e63)); horn.position.set(x, 2.1, 1.4); g.add(horn); } for (const z of [-0.8, 0.8]) for (const x of [-0.35, 0.35]) { const lg = box(0.2, 0.7, 0.2, mat(0xdddddd)); lg.position.set(x, 0.35, z); g.add(lg); } const spot = box(0.6, 0.5, 0.05, mat(0x3e2723)); spot.position.set(0.56, 1.3, 0); spot.rotation.y = Math.PI / 2; g.add(spot); }
      if (kind === 'coin') { const c = new THREE.Mesh(coinGeo, coinMat); c.rotation.x = Math.PI / 2; c.position.y = 1.1; g.add(c); }
      scene.add(g); return g;
    };
    const st = { lane: 0, x: 0, y: 0, vy: 0, slide: 0, speed: 16, dist: 0, coins: 0, next: -30, over: false, t: 0, crash: 0 };
    const spawn = (z: number) => {
      // a row: up to two blocked lanes so there is always a way through, plus coins
      const kinds: Kind[] = ['cart', 'bar', 'cloth', 'cow'], free = Math.floor(f() * 3), n = f() < 0.5 ? 1 : 2;
      const lanes = [-1, 0, 1].filter((l) => l !== free - 1).sort(() => f() - 0.5).slice(0, n);
      for (const l of lanes) { const k = kinds[Math.floor(f() * (st.dist < 300 ? 2 : 4))]; objs.push({ kind: k, lane: l, z, mesh: make(k) }); }
      if (f() < 0.7) for (let j = 0; j < 5; j++) objs.push({ kind: 'coin', lane: free - 1, z: z + 4 + j * 2.2, mesh: make('coin') });
    };
    const act = (d: string) => {
      if (st.over) return;
      if (d === 'left' && st.lane > -1) { st.lane--; sfx.play('whoosh', 0.3); }
      if (d === 'right' && st.lane < 1) { st.lane++; sfx.play('whoosh', 0.3); }
      if (d === 'up' && st.y <= 0.01) { st.vy = 11; st.slide = 0; sfx.play('bounce', 0.4); }
      if (d === 'down') { if (st.y > 0.01) st.vy = -16; st.slide = 0.7; sfx.play('whoosh', 0.3); }
    };
    // the first few rows are already on the street
    for (const z of [-48, -70, -92, -114, -136]) spawn(z);
    ctl.current = act;
    const offSwipe = swipe(renderer.domElement, (d) => { if (d !== 'tap') act(d); }, 22);
    const map: Record<string, string> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down', ' ': 'up' };
    const kd = (e: KeyboardEvent) => { if (map[e.key] && !e.repeat) { act(map[e.key]); e.preventDefault(); } };
    addEventListener('keydown', kd);
    const resize = () => { const w = el.clientWidth || 300, h = el.clientHeight || 300; renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px'; camera.aspect = w / h; camera.fov = w < h ? 75 : 60; camera.updateProjectionMatrix(); };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();
    let raf = 0, last = performance.now(), hudT = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (document.hidden) return;
      if (!st.over) {
        st.t += dt; st.speed = Math.min(42, 16 + st.t * 0.35); const dz = st.speed * dt; st.dist += dz;
        st.x += (st.lane * LANE - st.x) * Math.min(1, dt * 14);
        st.vy -= 32 * dt; st.y = Math.max(0, st.y + st.vy * dt); if (st.y === 0) st.vy = 0;
        if (st.slide > 0) st.slide -= dt;
        st.next += dz; if (st.next > 0) { spawn(FAR); st.next = -(14 + f() * 10) + Math.min(6, st.t * 0.05); }
        for (const o of objs) {
          o.z += dz; o.mesh.position.set(o.lane * LANE, 0, o.z);
          if (o.kind === 'coin') o.mesh.rotation.y += dt * 4;
          if (o.taken || Math.abs(o.z) > (o.kind === 'cart' || o.kind === 'cow' ? 1.6 : 0.6) || o.lane !== st.lane || Math.abs(st.x - st.lane * LANE) > 1) continue;
          if (o.kind === 'coin') { if (st.y < 2.2) { o.taken = true; o.mesh.visible = false; st.coins++; sfx.play('coin', 0.35); } continue; }
          const safe = (o.kind === 'bar' && st.y > 0.6) || (o.kind === 'cloth' && st.slide > 0);
          if (!safe) { st.over = true; st.crash = 1; sfx.play('boom', 0.7); const score = Math.floor(st.dist) + st.coins * 10; setHud({ score, coins: st.coins, msg: 'Crash!' }); setTimeout(() => onEnd({ score, text: `Ran ${Math.floor(st.dist)} m and picked up ${st.coins} coins` }), 1500); }
        }
        for (let k = objs.length - 1; k >= 0; k--) if (objs[k].z > 12) { scene.remove(objs[k].mesh); objs.splice(k, 1); }
        for (const sg of stalls) { sg.position.z += dz; if (sg.position.z > 10) sg.position.z -= 28 * 5; }
        hudT -= dt; if (hudT <= 0) { hudT = 0.2; setHud((h) => ({ score: Math.floor(st.dist) + st.coins * 10, coins: st.coins, msg: st.t > 3 ? '' : h.msg })); }
      }
      // runner pose
      const sw = st.over ? 0 : Math.sin(st.t * st.speed * 0.55) * 0.9;
      legs[0].rotation.x = sw; legs[1].rotation.x = -sw; arms[0].rotation.x = -sw * 0.8; arms[1].rotation.x = sw * 0.8;
      runner.position.set(st.x, st.y, 0);
      runner.scale.y = st.slide > 0 ? 0.55 : 1; runner.rotation.x = st.slide > 0 ? -0.5 : st.over ? -1.2 : 0;
      camera.position.set(st.x * 0.5, 4.8, 7.5); camera.lookAt(st.x * 0.4, 1.4, -8);
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); offSwipe(); removeEventListener('keydown', kd); renderer.dispose(); el.removeChild(renderer.domElement); };
  }, [seed]);
  return (
    <>
      <div class="cg-hud"><span>Score <b>{hud.score}</b></span><span>Coins <b>{hud.coins}</b></span></div>
      <div class="cg-center" style={{ padding: 0, position: 'relative' }}>
        <div ref={mount} style={{ width: '100%', height: '100%', minHeight: '300px' }} />
        {hud.msg && <div class="t2048-msg" style={{ bottom: '14%' }}>{hud.msg}</div>}
      </div>
      <div class="pad">{(['left', 'up', 'down', 'right'] as const).map((d) => <button key={d} class="btn" aria-label={d} onPointerDown={(e) => { e.preventDefault(); ctl.current?.(d); }}>{{ left: '◀', up: 'Jump', down: 'Slide', right: '▶' }[d]}</button>)}</div>
    </>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: BazaarDash,
  rules: `## Goal
Run through the busy bazaar for as long as you can, picking up coins.

## Controls
Swipe or use the arrow keys (or WASD): **← →** change lane, **↑** jump, **↓** slide.

## Obstacles
Dodge handcarts and wandering cows, jump over the red barriers and slide under the hanging cloth. The crowd gets faster the longer you run. Your score is the distance in metres plus ten for every coin.`,
};
export default game;
