import { useEffect, useRef, useState } from 'preact/hooks';
import * as THREE from 'three';
import type { ComponentGame, GameProps } from '../../core/types';
import { rng } from '../../core/rng';
import { fmtTime } from '../../core/util';

/** a quarter turn: layer at `layer` along axis (0 x, 1 y, 2 z), turned dir × 90° about the positive axis */
interface Turn { axis: number; layer: number; dir: number }
const COLORS = [0xb71234, 0xff5800, 0xf5f5f5, 0xffd500, 0x009b48, 0x0046ad]; // +x R, -x L, +y U, -y D, +z F, -z B
const FACES: Record<string, [number, number]> = { R: [0, 1], L: [0, -1], U: [1, 1], D: [1, -1], F: [2, 1], B: [2, -1] };
const AX = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];

function rounded(size: number, r: number) {
  const s = size / 2, sh = new THREE.Shape();
  sh.moveTo(-s + r, -s); sh.lineTo(s - r, -s); sh.quadraticCurveTo(s, -s, s, -s + r); sh.lineTo(s, s - r); sh.quadraticCurveTo(s, s, s - r, s);
  sh.lineTo(-s + r, s); sh.quadraticCurveTo(-s, s, -s, s - r); sh.lineTo(-s, -s + r); sh.quadraticCurveTo(-s, -s, -s + r, -s);
  return new THREE.ShapeGeometry(sh, 4);
}

function MagicCube({ options, seed, sfx, onEnd }: GameProps) {
  const n = +options.size || 3;
  const mount = useRef<HTMLDivElement>(null);
  const api = useRef<{ turn(t: Turn, animate: boolean, user: boolean): void; undo(): void } | null>(null);
  const [moves, setMoves] = useState(0);
  const [start, setStart] = useState(0);
  const [now, setNow] = useState(0);
  const [solved, setSolved] = useState(false);
  const [err, setErr] = useState('');
  const half = (n - 1) / 2;

  useEffect(() => { if (!start || solved) return; const id = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(id); }, [start, solved]);

  useEffect(() => {
    const el = mount.current!;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { setErr('This game needs 3D graphics (WebGL), which is not available here.'); return; }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    el.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = 'none';
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
    scene.add(new THREE.AmbientLight(0xffffff, 1.1));
    const dl = new THREE.DirectionalLight(0xffffff, 1.5); dl.position.set(4, 9, 7); scene.add(dl);
    const dl2 = new THREE.DirectionalLight(0xffffff, 0.5); dl2.position.set(-6, -3, -5); scene.add(dl2);
    const root = new THREE.Group(); scene.add(root);
    const body = new THREE.BoxGeometry(0.97, 0.97, 0.97), black = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.6 });
    const stickerGeo = rounded(0.84, 0.12), mats = COLORS.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.35 }));
    const cubies: THREE.Group[] = [], stickers: THREE.Mesh[] = [];
    const vals = Array.from({ length: n }, (_, k) => k - half);
    for (const x of vals) for (const y of vals) for (const z of vals) {
      if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) < half - 0.01) continue;
      const g = new THREE.Group();
      g.add(new THREE.Mesh(body, black));
      const p = [x, y, z];
      for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
        if (Math.abs(p[a] - s * half) > 0.01) continue;
        const m = new THREE.Mesh(stickerGeo, mats[a * 2 + (s > 0 ? 0 : 1)]);
        const nrm = AX[a].clone().multiplyScalar(s);
        m.position.copy(nrm.clone().multiplyScalar(0.487));
        m.lookAt(nrm.clone().multiplyScalar(2));
        m.userData.color = a * 2 + (s > 0 ? 0 : 1);
        g.add(m); stickers.push(m);
      }
      g.position.set(x, y, z);
      root.add(g); cubies.push(g);
    }
    // camera orbit
    let theta = -0.6, phi = 0.48;
    const dist = n * 3.4 + 3.2;
    const place = () => { camera.position.set(dist * Math.cos(phi) * Math.sin(theta), dist * Math.sin(phi), dist * Math.cos(phi) * Math.cos(theta)); camera.lookAt(0, 0, 0); };
    place();
    const resize = () => { const w = el.clientWidth || 300, h = el.clientHeight || 300; renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px'; camera.aspect = w / h; camera.fov = w < h ? 44 : 32; camera.updateProjectionMatrix(); };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();

    // turning
    const queue: { t: Turn; animate: boolean; user: boolean }[] = [];
    const history: Turn[] = [];
    let anim: { pivot: THREE.Object3D; t: Turn; t0: number; dur: number; user: boolean } | null = null;
    const isSolved = () => {
      for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
        const nrm = AX[a].clone().multiplyScalar(s), seen = new Set<number>(), wn = new THREE.Vector3();
        for (const st of stickers) { st.getWorldDirection(wn); if (wn.dot(nrm) > 0.9) seen.add(st.userData.color); }
        if (seen.size !== 1) return false;
      }
      return true;
    };
    const settle = (pivot: THREE.Object3D) => {
      for (const c of [...pivot.children]) {
        root.attach(c);
        c.position.set(Math.round(c.position.x * 2) / 2, Math.round(c.position.y * 2) / 2, Math.round(c.position.z * 2) / 2);
        // snap the orientation to an exact quarter-turn rotation
        const m = new THREE.Matrix4().makeRotationFromQuaternion(c.quaternion);
        for (let i = 0; i < 16; i++) m.elements[i] = Math.round(m.elements[i]);
        c.quaternion.setFromRotationMatrix(m);
      }
      root.remove(pivot);
    };
    const begin = (t: Turn, animate: boolean, user: boolean) => {
      const pivot = new THREE.Object3D(); root.add(pivot);
      for (const c of cubies) if (Math.abs(c.position.getComponent(t.axis) - t.layer) < 0.05) pivot.attach(c);
      if (!animate) { pivot.rotateOnAxis(AX[t.axis], (t.dir * Math.PI) / 2); pivot.updateMatrixWorld(true); settle(pivot); return; }
      anim = { pivot, t, t0: performance.now(), dur: 170, user };
    };
    const after = (user: boolean) => {
      if (!user) return;
      if (isSolved()) { setSolved(true); sfx.play('win'); }
    };
    api.current = {
      turn: (t, animate, user) => { queue.push({ t, animate, user }); if (user) { history.push(t); setMoves((m) => m + 1); setStart((s) => s || Date.now()); setNow(Date.now()); } },
      undo: () => { const t = history.pop(); if (t) { queue.push({ t: { ...t, dir: -t.dir }, animate: true, user: true }); setMoves((m) => m + 1); } },
    };
    // scramble
    const f = rng({ seed }).f;
    let last = -1;
    for (let k = 0; k < 12 + n * n * 3; k++) {
      let axis = 0;
      do axis = Math.floor(f() * 3); while (axis === last);
      last = axis;
      begin({ axis, layer: vals[Math.floor(f() * n)], dir: f() < 0.5 ? 1 : -1 }, false, false);
    }
    if (isSolved()) begin({ axis: 0, layer: half, dir: 1 }, false, false);

    // input
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    const cast = (e: PointerEvent) => { const r = renderer.domElement.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); };
    let press: { x: number; y: number; hit: THREE.Intersection | null; nrm: THREE.Vector3; used: boolean; th: number; ph: number } | null = null;
    const down = (e: PointerEvent) => {
      cast(e);
      const hit = ray.intersectObjects(stickers, false)[0] || null;
      const nrm = new THREE.Vector3();
      if (hit) { (hit.object as THREE.Mesh).getWorldDirection(nrm); nrm.set(Math.round(nrm.x), Math.round(nrm.y), Math.round(nrm.z)); }
      press = { x: e.clientX, y: e.clientY, hit, nrm, used: false, th: theta, ph: phi };
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const moveP = (e: PointerEvent) => {
      if (!press) return;
      const dx = e.clientX - press.x, dy = e.clientY - press.y;
      if (!press.hit) { theta = press.th - dx * 0.008; phi = Math.max(-1.35, Math.min(1.35, press.ph + dy * 0.008)); place(); return; }
      if (press.used || Math.hypot(dx, dy) < 12 || anim || queue.length > 2) return;
      // where the drag goes on the face's plane
      cast(e);
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(press.nrm, press.hit.point), p = new THREE.Vector3();
      if (!ray.ray.intersectPlane(plane, p)) return;
      const d = p.sub(press.hit.point);
      let best = -1, bv = 0;
      for (let a = 0; a < 3; a++) { if (Math.abs(press.nrm.getComponent(a)) > 0.5) continue; if (Math.abs(d.getComponent(a)) > bv) { bv = Math.abs(d.getComponent(a)); best = a; } }
      if (best < 0 || bv < 0.12) return;
      const dir = AX[best].clone().multiplyScalar(Math.sign(d.getComponent(best)));
      const axisV = new THREE.Vector3().crossVectors(press.nrm, dir);
      const axis = [0, 1, 2].find((a) => Math.abs(axisV.getComponent(a)) > 0.5)!;
      const cubie = press.hit.object.parent as THREE.Group;
      api.current!.turn({ axis, layer: Math.round(cubie.position.getComponent(axis) * 2) / 2, dir: Math.sign(axisV.getComponent(axis)) }, true, true);
      press.used = true;
    };
    const upP = () => { press = null; };
    renderer.domElement.addEventListener('pointerdown', down);
    renderer.domElement.addEventListener('pointermove', moveP);
    renderer.domElement.addEventListener('pointerup', upP);
    renderer.domElement.addEventListener('pointercancel', upP);

    let raf = 0;
    const loop = (tm: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden) return;
      if (!anim && queue.length) { const q = queue.shift()!; begin(q.t, q.animate, q.user); if (!q.animate) after(q.user); else sfx.play('tick', 0.35); }
      if (anim) {
        const k = Math.min(1, (tm - anim.t0) / anim.dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        anim.pivot.setRotationFromAxisAngle(AX[anim.t.axis], (anim.t.dir * Math.PI * e) / 2);
        if (k >= 1) { anim.pivot.updateMatrixWorld(true); settle(anim.pivot); const u = anim.user; anim = null; after(u); }
      }
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', down);
      renderer.domElement.removeEventListener('pointermove', moveP);
      renderer.domElement.removeEventListener('pointerup', upP);
      renderer.dispose(); body.dispose(); stickerGeo.dispose(); black.dispose(); mats.forEach((m) => m.dispose());
      el.removeChild(renderer.domElement);
      api.current = null;
    };
  }, [n, seed]);

  useEffect(() => {
    if (!solved) return;
    const time = Date.now() - (start || Date.now());
    const id = setTimeout(() => onEnd({ won: true, time, score: moves, lowIsBetter: true, text: `Solved in ${moves} moves · ${fmtTime(time)}` }), 1200);
    return () => clearTimeout(id);
  }, [solved]);

  const face = (k: string, prime: boolean) => { const [axis, s] = FACES[k]; api.current?.turn({ axis, layer: s * half, dir: prime ? s : -s }, true, true); };
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const k = e.key.toUpperCase();
      if (FACES[k] && !e.ctrlKey && !e.metaKey) { face(k, e.shiftKey); e.preventDefault(); }
      if ((e.key === 'z' || e.key === 'Z') && (e.ctrlKey || e.metaKey)) api.current?.undo();
    };
    addEventListener('keydown', kd);
    return () => removeEventListener('keydown', kd);
  }, [n]);

  return (
    <>
      <div class="cg-hud">
        <span>Moves <b>{moves}</b></span>
        <span>Time <b>{fmtTime(start ? (solved ? now : Math.max(now, start)) - start : 0)}</b></span>
        <button class="btn" onClick={() => api.current?.undo()} disabled={!moves || solved}>↶ Undo</button>
      </div>
      <div class="cg-center" style={{ padding: 0 }}>
        {err ? <p style={{ color: 'var(--mu)', padding: '20px' }}>{err}</p> : <div ref={mount} style={{ width: '100%', height: '100%', minHeight: '300px' }} />}
      </div>
      <div class="pad cube-pad">
        {Object.keys(FACES).map((k) => (
          <span key={k} class="cube-pair">
            <button class="btn" onClick={() => face(k, false)}>{k}</button>
            <button class="btn" onClick={() => face(k, true)}>{k}′</button>
          </span>
        ))}
      </div>
    </>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: MagicCube,
  options: [{ key: 'size', label: 'Cube', type: 'select', default: 3, choices: [2, 3, 4, 5].map((v) => ({ value: v, label: `${v}×${v}×${v}` })) }],
  rules: `## Goal
Turn the layers until every face of the cube is a single colour.

## How to play
- **Drag a sticker** across the cube to turn its layer in that direction.
- **Drag the background** to look around the cube.
- Buttons and keys turn the outer faces: **U** up, **D** down, **L** left, **R** right, **F** front, **B** back — clockwise as you look at that face; with ′ (or Shift) anticlockwise. Ctrl+Z undoes.

## A way to start
Solve one face's edges as a cross, then its corners, then the middle layer, and finally the last face — a layer at a time.`,
};
export default game;
