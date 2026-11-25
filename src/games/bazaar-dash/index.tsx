/** Bazaar Dash — an endless runner through a busy Indian bazaar at sunset. Three lanes, handcarts,
 *  cows and auto-rickshaws to dodge, hurdles to jump, washing lines and banners to slide under, coins,
 *  four power-ups (magnet, kite ride, spring shoes, double score) and a shopkeeper who chases you
 *  whenever you stumble. */
import { useEffect, useRef, useState } from 'preact/hooks';
import * as THREE from 'three';
import type { ComponentGame, GameProps } from '../../core/types';
import { disk } from '../../core/store';
import { rng } from '../../core/rng';
import { swipe } from '../../kits/arcade';
import { DEPTH, LANE, NEED, POWER_INFO, SEG_L, chaser, coinMesh, obstacle, pose, powerMesh, runner, segment, skyTexture, streetTexture, type ObKind, type PowerK } from './world';

const SPAWN_Z = -150, SEGS = 9, GRAV = 34, MAX_COINS = 160;
interface Ob { k: ObKind; lane: number; z: number; mesh: THREE.Object3D; vz: number; hit?: boolean }
interface Coin { lane: number; x: number; z: number; y: number; taken: boolean; pull: boolean }
interface Pow { k: PowerK; lane: number; z: number; mesh: THREE.Object3D }
type Hud = { score: number; coins: number; mult: number; power: [PowerK, number][]; best: number; dist: number };

function BazaarDash({ seed, sfx, onEnd }: GameProps) {
  const mount = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<'ready' | 'run' | 'over'>('ready');
  const [hud, setHud] = useState<Hud>({ score: 0, coins: 0, mult: 1, power: [], best: disk.get('bazaar-dash:best', 0), dist: 0 });
  const [msg, setMsg] = useState<string>('');
  const [end, setEnd] = useState<{ why: string; score: number; coins: number; dist: number; best: boolean } | null>(null);
  const [noGL, setNoGL] = useState(false);
  const ctl = useRef<{ act(d: string): void; start(): void } | null>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  useEffect(() => {
    const el = mount.current!;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch { setNoGL(true); return; }
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement); renderer.domElement.style.display = 'block';
    const scene = new THREE.Scene();
    scene.background = skyTexture();
    scene.fog = new THREE.Fog('#f4ad74', 45, 150);
    const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 400);
    scene.add(new THREE.HemisphereLight('#ffe3b8', '#6b4a2b', 1.15));
    const sun = new THREE.DirectionalLight('#ffd6a6', 1.9);
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 50 });
    scene.add(sun, sun.target);
    // the setting sun at the end of the street
    const sc = document.createElement('canvas'); sc.width = sc.height = 128;
    const sg = sc.getContext('2d')!, gr = sg.createRadialGradient(64, 64, 6, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(0.25, 'rgba(255,214,140,.95)'); gr.addColorStop(0.6, 'rgba(255,150,80,.35)'); gr.addColorStop(1, 'rgba(255,120,60,0)');
    sg.fillStyle = gr; sg.fillRect(0, 0, 128, 128);
    const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(sc), fog: false, depthWrite: false }));
    sunSprite.scale.set(70, 70, 1); sunSprite.position.set(0, 22, -280); scene.add(sunSprite);
    // the street
    const tex = streetTexture(); tex.repeat.set(2, 100);
    const street = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 400), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
    street.rotation.x = -Math.PI / 2; street.position.set(0, 0, -150); street.receiveShadow = true; scene.add(street);
    for (const x of [-LANE / 2, LANE / 2]) { const groove = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 400), new THREE.MeshBasicMaterial({ color: '#5e4c36', transparent: true, opacity: 0.5 })); groove.rotation.x = -Math.PI / 2; groove.position.set(x, 0.01, -150); scene.add(groove); }
    const segs: THREE.Group[] = [];
    for (let k = 0; k < SEGS; k++) { const s = segment(seed + k * 101); s.position.z = -k * SEG_L + SEG_L; scene.add(s); segs.push(s); }
    // people
    const hero = runner(); scene.add(hero.root); hero.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
    const boss = chaser(); scene.add(boss.root); boss.root.rotation.y = 0;
    const blob = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.25, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02; scene.add(blob);
    // coins and sparkle
    const coins = coinMesh(MAX_COINS); scene.add(coins);
    const sparkGeo = new THREE.BufferGeometry(), sparkN = 240, sparkPos = new Float32Array(sparkN * 3), sparkV = new Float32Array(sparkN * 3), sparkT = new Float32Array(sparkN);
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ color: '#fff3b0', size: 0.18, transparent: true, depthWrite: false }));
    scene.add(sparks);
    let sparkI = 0;
    const burst = (x: number, y: number, z: number, n = 10, sp = 3) => { for (let k = 0; k < n; k++) { const i = sparkI++ % sparkN; sparkPos.set([x, y, z], i * 3); sparkV.set([(Math.random() - 0.5) * sp, Math.random() * sp, (Math.random() - 0.5) * sp], i * 3); sparkT[i] = 0.6; } };

    const f = rng({ seed }).f, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    const st = {
      lane: 0, prevLane: 0, x: 0, y: 0, vy: 0, slide: 0, speed: 15, dist: 0, coins: 0, t: 0, next: 24, over: false, overT: 0, why: '',
      stumble: 0, chase: 2.5, power: {} as Partial<Record<PowerK, number>>, nextPow: 180 + f() * 120, phase: 0, shake: 0, kiteY: 0,
    };
    const obs: Ob[] = [], cs: Coin[] = [], pows: Pow[] = [];
    const laneFree = (lane: number, z: number, span: number) => !obs.some((o) => o.lane === lane && Math.abs(o.z - z) < span);
    const addCoins = (lane: number, z0: number, n: number, gap = 2.2, arc = 0, air = 0) => { for (let j = 0; j < n; j++) { if (cs.length >= MAX_COINS) return; const tt = n > 1 ? j / (n - 1) : 0; cs.push({ lane, x: lane * LANE, z: z0 - j * gap, y: air || 1 + Math.sin(tt * Math.PI) * arc, taken: false, pull: false }); } };
    const spawnRow = (z: number) => {
      const d = Math.min(1, st.t / 120);
      if (st.power.kite) { addCoins(Math.floor(f() * 3) - 1, z, 8, 2.4, 0, 6.6); return; }
      // now and then an auto-rickshaw comes the other way, alone in its lane
      if (st.t > 25 && f() < 0.12 + d * 0.1) { const lane = Math.floor(f() * 3) - 1; obs.push({ k: 'auto', lane, z: z - 30, mesh: obstacle('auto', Math.floor(f() * 3)), vz: 9 + d * 6 }); addCoins(lane === 0 ? 1 : 0, z, 6); return; }
      const kinds: ObKind[][] = [['hurdle', 'crates'], ['line', 'banner'], ['cart', 'cow']];
      const free = Math.floor(f() * 3) - 1, blocked = f() < 0.35 + d * 0.35 ? 2 : 1;
      const lanes = [-1, 0, 1].filter((l) => l !== free).sort(() => f() - 0.5).slice(0, blocked);
      if (blocked === 2 && f() < d * 0.5) lanes.push(free); // all three lanes — then the free one only needs a jump or a slide
      for (const lane of lanes) {
        const mustPass = lane === free;
        const group = mustPass ? kinds[Math.floor(f() * 2)] : kinds[f() < 0.45 ? 2 : Math.floor(f() * 2)];
        const k = group[Math.floor(f() * group.length)];
        obs.push({ k, lane, z, mesh: obstacle(k, Math.floor(f() * 3)), vz: 0 });
        if (NEED[k] === 'jump' && f() < 0.5) addCoins(lane, z + 3.5, 5, 1.75, 1.9);
      }
      if (!lanes.includes(free) && f() < 0.75) addCoins(free, z + 4, 6 + Math.floor(f() * 4));
      if (st.dist > st.nextPow) { st.nextPow = st.dist + 300 + f() * 250; const ks = Object.keys(POWER_INFO) as PowerK[], k = ks[Math.floor(f() * ks.length)]; const pl = lanes.includes(free) ? [-1, 0, 1].find((l) => !lanes.includes(l)) ?? free : free; pows.push({ k, lane: pl, z: z - 8, mesh: powerMesh(k) }); }
    };
    for (const z of [-46, -72, -98, -124]) spawnRow(z);
    for (const o of obs) scene.add(o.mesh);
    for (const p of pows) scene.add(p.mesh);
    const act = (dir: string) => {
      if (phaseRef.current !== 'run' || st.over) return;
      if (dir === 'left' && st.lane > -1) { st.prevLane = st.lane; st.lane--; sfx.play('whoosh', 0.25); }
      if (dir === 'right' && st.lane < 1) { st.prevLane = st.lane; st.lane++; sfx.play('whoosh', 0.25); }
      if (dir === 'up' && st.y <= 0.02 && !st.power.kite) { st.vy = st.power.shoes ? 16.5 : 11.5; st.slide = 0; sfx.play('bounce', 0.35); }
      if (dir === 'down' && !st.power.kite) { if (st.y > 0.05) st.vy = -22; st.slide = 0.75; sfx.play('whoosh', 0.3); }
    };
    const start = () => { if (phaseRef.current !== 'ready') return; setPhase('run'); phaseRef.current = 'run'; sfx.play('chime', 0.4); setMsg('Run!'); setTimeout(() => setMsg(''), 1200); };
    ctl.current = { act, start };
    const offSwipe = swipe(renderer.domElement, (d) => { if (d === 'tap') start(); else { start(); act(d); } }, 20);
    const keyMap: Record<string, string> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down', A: 'left', D: 'right', W: 'up', S: 'down', ' ': 'up' };
    const kd = (e: KeyboardEvent) => { const m = keyMap[e.key]; if (!m || e.repeat) return; e.preventDefault(); start(); act(m); };
    addEventListener('keydown', kd);
    const resize = () => { const w = el.clientWidth || 300, h = el.clientHeight || 300; renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px'; camera.aspect = w / h; camera.fov = w < h ? 76 : 60; camera.updateProjectionMatrix(); };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();
    let extra = 0; // distance run while the double-score power was on counts twice
    const finish = (why: string) => {
      if (st.over) return;
      st.over = true; st.why = why; st.overT = 0; sfx.play('boom', 0.6); st.shake = 0.5;
      const score = Math.floor(st.dist + extra) + st.coins * 10;
      const best = disk.get('bazaar-dash:best', 0), isBest = score > best;
      if (isBest) disk.set('bazaar-dash:best', score);
      setTimeout(() => { setEnd({ why, score, coins: st.coins, dist: Math.floor(st.dist), best: isBest }); setPhase('over'); phaseRef.current = 'over'; onEnd({ score, text: `${why} Ran ${Math.floor(st.dist)} m and picked up ${st.coins} coins.` }); }, 1400);
    };
    let raf = 0, last = performance.now(), hudT = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (document.hidden) return;
      const running = phaseRef.current === 'run' && !st.over;
      if (running) {
        st.t += dt;
        st.speed = Math.min(34, 15 + st.t * 0.12);
        const dz = st.speed * dt;
        st.dist += dz;
        if ((st.power.double || 0) > 0) extra += dz;
        for (const k of Object.keys(st.power) as PowerK[]) { st.power[k]! -= dt; if (st.power[k]! <= 0) delete st.power[k]; }
        // movement
        st.x += (st.lane * LANE - st.x) * Math.min(1, dt * 13);
        if (st.power.kite) { st.kiteY += (6.6 - st.kiteY) * Math.min(1, dt * 3); st.y = st.kiteY; st.vy = 0; }
        else { if (st.kiteY > 0) { st.y = st.kiteY; st.kiteY = 0; st.vy = 0; } st.vy -= GRAV * dt; st.y = Math.max(0, st.y + st.vy * dt); if (st.y === 0) st.vy = 0; }
        if (st.slide > 0) st.slide -= dt;
        if (st.stumble > 0) st.stumble -= dt;
        st.chase = Math.max(0, st.chase - dt);
        // new rows
        st.next -= dz;
        if (st.next <= 0) { spawnRow(SPAWN_Z); st.next = Math.max(12, 26 - st.t * 0.07) + f() * 6; for (const o of obs) if (!o.mesh.parent) scene.add(o.mesh); for (const p of pows) if (!p.mesh.parent) scene.add(p.mesh); }
        // obstacles
        const feet = st.y, head = st.slide > 0 ? 0.95 : 2.2;
        for (const o of obs) {
          o.z += dz + o.vz * dt;
          const depth = DEPTH[o.k] / 2 + 0.35;
          if (o.hit || Math.abs(o.z) > depth || st.power.kite) continue;
          const inLane = Math.abs(st.x - o.lane * LANE) < 1.05;
          if (!inLane) continue;
          const need = NEED[o.k], top = o.k === 'cart' ? 2.7 : o.k === 'cow' ? 2.25 : o.k === 'auto' ? 2.4 : o.k === 'hurdle' ? 1.0 : 1.12, bottom = o.k === 'line' ? 1.75 : 1.95;
          const clear = need === 'jump' ? feet > top : need === 'slide' ? head < bottom : feet > top;
          if (clear) continue;
          // coming in from the side is a stumble, running into it is a crash
          const sideways = Math.abs(st.x - st.lane * LANE) > 0.35 && st.prevLane !== st.lane && Math.abs(o.z) < depth - 0.2;
          o.hit = true;
          if (sideways && need === 'dodge') {
            st.lane = st.prevLane; st.stumble = 0.6; st.shake = 0.25; sfx.play('thud', 0.7);
            if (st.chase > 0) finish('The shopkeeper caught you!'); else { st.chase = 6; setMsg('Stumbled! The shopkeeper is right behind you'); setTimeout(() => setMsg(''), 1800); }
          } else finish(o.k === 'cow' ? 'You ran into a cow!' : o.k === 'auto' ? 'An auto-rickshaw got you!' : o.k === 'cart' ? 'You crashed into a cart!' : need === 'jump' ? 'You tripped over the ' + (o.k === 'hurdle' ? 'hurdle!' : 'crates!') : 'You ran into the ' + (o.k === 'line' ? 'washing line!' : 'banner!'));
        }
        for (let k = obs.length - 1; k >= 0; k--) if (obs[k].z > 12) { scene.remove(obs[k].mesh); obs.splice(k, 1); }
        // coins
        for (const c of cs) {
          c.z += dz;
          if (c.taken) continue;
          if (st.power.magnet && Math.abs(c.z) < 18) c.pull = true;
          if (c.pull) { c.x += (st.x - c.x) * Math.min(1, dt * 9); c.y += (st.y + 1.1 - c.y) * Math.min(1, dt * 9); c.z += (0 - c.z) * Math.min(1, dt * 7); }
          if (Math.abs(c.z) < 0.8 && Math.abs(c.x - st.x) < 0.9 && c.y > feet - 0.3 && c.y < feet + 2.4) { c.taken = true; st.coins += (st.power.double ? 2 : 1); sfx.play('coin', 0.25); burst(c.x, c.y, c.z, 8, 3); }
        }
        for (let k = cs.length - 1; k >= 0; k--) if (cs[k].z > 10 || cs[k].taken) cs.splice(k, 1);
        // power-ups
        for (const p of pows) {
          p.z += dz;
          if (Math.abs(p.z) < 1 && Math.abs(st.x - p.lane * LANE) < 1 && !p.mesh.userData.taken) {
            p.mesh.userData.taken = true; scene.remove(p.mesh); st.power[p.k] = POWER_INFO[p.k].secs; sfx.play('chime', 0.6); burst(st.x, 1.5, 0, 30, 5);
            setMsg(POWER_INFO[p.k].name + '!'); setTimeout(() => setMsg(''), 1500);
            if (p.k === 'kite') { st.slide = 0; for (const c of cs) if (c.z < -10) c.y = 6.6; }
          }
        }
        for (let k = pows.length - 1; k >= 0; k--) if (pows[k].z > 10 || pows[k].mesh.userData.taken) { scene.remove(pows[k].mesh); pows.splice(k, 1); }
        // scenery moves past
        for (const s of segs) { s.position.z += dz; if (s.position.z > SEG_L * 1.5) s.position.z -= SEGS * SEG_L; }
        tex.offset.y -= dz / 4;
        hudT -= dt;
        if (hudT <= 0) { hudT = 0.15; setHud((h) => ({ ...h, score: Math.floor(st.dist + extra) + st.coins * 10, coins: st.coins, mult: st.power.double ? 2 : 1, power: (Object.keys(st.power) as PowerK[]).map((k) => [k, st.power[k]!]), dist: Math.floor(st.dist) })); }
      } else if (st.over) st.overT += dt;
      // ---- pose and place everyone
      if (running) st.phase += dt * (6 + st.speed * 0.32);
      const air = st.y > 0.15 && !st.power.kite;
      pose(hero, phaseRef.current === 'ready' ? Math.sin(now / 400) * 0.2 : st.phase, { air: air ? 1 : 0, slide: st.slide > 0 ? 1 : 0, stumble: st.stumble > 0 ? st.stumble : 0, caught: st.over ? st.overT : 0 });
      if (phaseRef.current === 'ready') { for (const l of hero.leg) l.rotation.x = 0; for (const sh of hero.shin) sh.rotation.x = 0; hero.arm[0].rotation.x = 0.2; hero.arm[1].rotation.x = 0.2; }
      hero.root.position.set(st.x, st.y, 0);
      hero.root.rotation.y = (st.lane * LANE - st.x) * -0.12;
      if (st.power.kite) { hero.root.rotation.x = -0.25; hero.arm[0].rotation.x = 2.8; hero.arm[1].rotation.x = 2.8; } else hero.root.rotation.x = 0;
      blob.position.set(st.x, 0.02, 0); blob.scale.setScalar(Math.max(0.3, 1 - st.y * 0.12));
      // the shopkeeper: close behind at the start and after a stumble, far back otherwise
      const want = st.over ? 2.4 : phaseRef.current === 'ready' ? 4.2 : st.chase > 0 ? 4.4 : 18;
      const bz = boss.root.position.z + (want - boss.root.position.z) * Math.min(1, dt * (st.chase > 0 || st.over ? 3 : 1.6));
      // keep him to one side so he never hides the runner
      const bx = st.over ? st.x : st.x + (st.lane > 0 ? -1.5 : 1.5);
      boss.root.position.set(boss.root.position.x + (bx - boss.root.position.x) * Math.min(1, dt * 4), 0, bz);
      boss.root.visible = bz < 12;
      pose(boss, phaseRef.current === 'ready' ? 0 : st.phase * 0.9 + 1, {});
      if (phaseRef.current === 'ready' || st.over) { boss.arm[1].rotation.x = 2.6 + Math.sin(now / 120) * 0.4; }
      // coins
      let n = 0;
      for (const c of cs) { if (c.taken || c.z < SPAWN_Z - 5) continue; q.setFromAxisAngle(v3.set(0, 1, 0), now / 300 + c.z * 0.3); m4.compose(v3.set(c.x, c.y + Math.sin(now / 250 + c.z) * 0.08, c.z), q, one); coins.setMatrixAt(n++, m4); }
      coins.count = n; coins.instanceMatrix.needsUpdate = true;
      for (const p of pows) { p.mesh.position.set(p.lane * LANE, 1.3 + Math.sin(now / 300) * 0.15, p.z); p.mesh.rotation.y = now / 500; }
      for (const o of obs) { o.mesh.position.set(o.lane * LANE, 0, o.z); if (o.k === 'cow') o.mesh.rotation.y = Math.PI + Math.sin(now / 900 + o.z) * 0.15; if (o.k === 'auto') o.mesh.rotation.y = 0; }
      // sparkles
      for (let i = 0; i < sparkN; i++) { if (sparkT[i] <= 0) { sparkPos[i * 3 + 1] = -50; continue; } sparkT[i] -= dt; sparkV[i * 3 + 1] -= 9 * dt; for (let a = 0; a < 3; a++) sparkPos[i * 3 + a] += sparkV[i * 3 + a] * dt; }
      sparkGeo.getAttribute('position').needsUpdate = true;
      // camera and light follow the runner
      if (st.shake > 0) st.shake -= dt;
      const sh = st.shake > 0 ? (Math.random() - 0.5) * st.shake * 0.6 : 0;
      const kite = st.power.kite ? 1 : 0, tall = camera.aspect < 1;
      camera.position.set(st.x * 0.55 + sh, (tall ? 4.8 : 4.2) + st.y * 0.45 + kite * 1.5, tall ? 8.4 : 7.2);
      camera.lookAt(st.x * 0.45, 1.5 + st.y * 0.55, -10);
      sun.position.set(st.x + 7, 16, 9); sun.target.position.set(st.x, 0, -3);
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); offSwipe(); removeEventListener('keydown', kd); renderer.dispose(); el.removeChild(renderer.domElement); };
  }, [seed]);

  return (
    <>
      <div class="cg-hud bd-hud">
        <span>Score <b>{hud.score.toLocaleString('en-IN')}</b>{hud.mult > 1 && <em class="bd-x2">×2</em>}</span>
        <span><i class="bd-coin" /> <b>{hud.coins}</b></span>
        <span class="muted">{hud.dist} m</span>
        {hud.power.map(([k, t]) => <span key={k} class="bd-pow" style={{ borderColor: POWER_INFO[k].col }}>{POWER_INFO[k].name} <i style={{ width: `${(t / POWER_INFO[k].secs) * 100}%`, background: POWER_INFO[k].col }} /></span>)}
      </div>
      <div class="cg-center" style={{ padding: 0, position: 'relative' }}>
        <div ref={mount} style={{ width: '100%', height: '100%', minHeight: '300px' }} />
        {noGL && <div class="overlay"><div class="panel center"><h2>3D graphics are off</h2><p class="muted">Bazaar Dash needs WebGL, which this device or browser has turned off.</p></div></div>}
        {msg && phase === 'run' && <div class="bd-msg">{msg}</div>}
        {phase === 'ready' && !noGL && (
          <div class="bd-start" onPointerDown={(e) => { e.preventDefault(); ctl.current?.start(); }}>
            <div class="bd-logo">BAZAAR DASH</div>
            <p>The shopkeeper saw you sneak a laddoo. Run!</p>
            <button class="btn primary big">Start running</button>
            <p class="hb-small">Swipe or use the arrow keys: ← → change lane · ↑ jump · ↓ slide{hud.best ? ` · best ${hud.best.toLocaleString('en-IN')}` : ''}</p>
          </div>
        )}
        {phase === 'over' && end && (
          <div class="overlay" style={{ background: 'rgba(1,4,9,.35)' }}>
            <div class="panel center" style={{ maxWidth: '380px' }}>
              <h2>{end.why}</h2>
              <p style={{ fontSize: '30px', fontWeight: 800, margin: '8px 0', color: '#ffd54f' }}>{end.score.toLocaleString('en-IN')}</p>
              <p class="muted">{end.dist} m · {end.coins} coins{end.best ? ' · a new best!' : ''}</p>
            </div>
          </div>
        )}
      </div>
      <div class="pad">
        {(['left', 'up', 'down', 'right'] as const).map((d) => <button key={d} class="btn" aria-label={d} onPointerDown={(e) => { e.preventDefault(); ctl.current?.start(); ctl.current?.act(d); }}>{{ left: '◀', up: 'Jump', down: 'Slide', right: '▶' }[d]}</button>)}
      </div>
    </>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: BazaarDash,
  rules: `## Goal
Run through the bazaar for as long as you can. Your score is the distance in metres plus ten points for every coin.

## Controls
Swipe or use the arrow keys (or WASD): **← →** change lane, **↑** jump (Space works too), **↓** slide — or drop straight down from a jump.

## In the way
* **Hurdles** and **crates**: jump over them.
* **Washing lines** and **banners**: slide under them.
* **Handcarts**, **cows** and **auto-rickshaws** coming the other way: change lane.

Bump into something from the side and you stumble — the shopkeeper catches up. Stumble again while he is right behind you and he has you.

## Power-ups
**Coin magnet** pulls in every coin nearby · **Kite ride** lifts you over the street · **Spring shoes** jump high enough to clear a cart · **Double score** doubles coins and distance.

The bazaar gets faster the longer you run.`,
};
export default game;
