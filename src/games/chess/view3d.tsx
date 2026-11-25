/** Chess in 3D: a wooden board with turned ivory and ebony pieces. Drag to walk round the board,
 *  scroll or pinch to zoom; tap a piece and then a square to move (legal squares show a dot). */
import { useEffect, useRef, useState } from 'preact/hooks';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Action, CustomViewProps } from '../../core/types';
import { inCheck, kingSq, type Pos } from '../../kits/chess';

interface View { pos: Pos; last: [number, number] | null }
const V2 = (x: number, y: number) => new THREE.Vector2(x, y);
const BASE = [V2(0, 0), V2(0.36, 0), V2(0.37, 0.04), V2(0.34, 0.08), V2(0.3, 0.1), V2(0.31, 0.13), V2(0.25, 0.16)];
const lathe = (pts: THREE.Vector2[]) => new THREE.LatheGeometry([...BASE, ...pts], 40);
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z);
const ng = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);

function knightHead() {
  const s = new THREE.Shape();
  s.moveTo(-0.17, 0); s.lineTo(0.2, 0); s.quadraticCurveTo(0.24, 0.24, 0.13, 0.4); s.lineTo(0.2, 0.47);
  s.quadraticCurveTo(0.17, 0.55, 0.06, 0.57); s.lineTo(-0.02, 0.62); s.lineTo(-0.06, 0.55);
  s.quadraticCurveTo(-0.24, 0.48, -0.3, 0.33); s.quadraticCurveTo(-0.32, 0.24, -0.24, 0.24); s.quadraticCurveTo(-0.1, 0.3, -0.04, 0.24);
  s.quadraticCurveTo(-0.2, 0.12, -0.17, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 3, curveSegments: 10 });
  g.translate(0, 0, -0.12); g.scale(1.12, 1.12, 1); g.rotateY(Math.PI / 2);
  return g;
}
/** one merged geometry per piece type */
const GEO: Record<string, THREE.BufferGeometry> = {};
function geo(t: string): THREE.BufferGeometry {
  if (GEO[t]) return GEO[t];
  let parts: THREE.BufferGeometry[] = [];
  if (t === 'p') parts = [lathe([V2(0.14, 0.28), V2(0.1, 0.42), V2(0.17, 0.45), V2(0.09, 0.49), V2(0, 0.5)]), at(new THREE.SphereGeometry(0.14, 24, 16), 0, 0.6, 0)];
  else if (t === 'r') {
    parts = [lathe([V2(0.21, 0.22), V2(0.2, 0.58), V2(0.27, 0.62), V2(0.27, 0.74), V2(0, 0.74)])];
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; parts.push(at(new THREE.BoxGeometry(0.1, 0.09, 0.08).rotateY(-a), Math.cos(a) * 0.21, 0.78, Math.sin(a) * 0.21)); }
  } else if (t === 'b') parts = [lathe([V2(0.13, 0.3), V2(0.1, 0.56), V2(0.19, 0.6), V2(0.1, 0.64), V2(0, 0.64)]), at(new THREE.SphereGeometry(0.15, 24, 16).scale(1, 1.45, 1), 0, 0.82, 0), at(new THREE.SphereGeometry(0.05, 12, 8), 0, 1.06, 0)];
  else if (t === 'q') {
    parts = [lathe([V2(0.15, 0.3), V2(0.11, 0.68), V2(0.21, 0.72), V2(0.13, 0.76), V2(0.2, 0.9), V2(0, 0.88)])];
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; parts.push(at(new THREE.SphereGeometry(0.04, 10, 8), Math.cos(a) * 0.19, 0.93, Math.sin(a) * 0.19)); }
    parts.push(at(new THREE.SphereGeometry(0.07, 14, 10), 0, 0.98, 0));
  } else if (t === 'k') parts = [lathe([V2(0.16, 0.3), V2(0.12, 0.72), V2(0.23, 0.78), V2(0.15, 0.82), V2(0.19, 0.94), V2(0, 0.95)]), at(new THREE.BoxGeometry(0.06, 0.24, 0.06), 0, 1.07, 0), at(new THREE.BoxGeometry(0.18, 0.06, 0.06), 0, 1.1, 0)];
  else parts = [lathe([V2(0.21, 0.22), V2(0, 0.24)]), at(knightHead(), 0, 0.2, 0)];
  GEO[t] = mergeGeometries(parts.map((p) => { const n = ng(p); n.deleteAttribute('uv'); if (!n.getAttribute('normal')) n.computeVertexNormals(); return n; }))!;
  return GEO[t];
}
function woodTexture(light: boolean) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!; g.fillStyle = light ? '#e8d2a8' : '#8a5a3a'; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) { g.fillStyle = `rgba(${light ? '120,80,40' : '40,20,10'},${0.05 + 0.08 * Math.abs(Math.sin(y * 0.21 + Math.sin(y * 0.05) * 3))})`; g.fillRect(0, y, 128, 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function frameTexture(flip: boolean) {
  const c = document.createElement('canvas'), S = 1024; c.width = c.height = S;
  const g = c.getContext('2d')!; g.fillStyle = '#3b2414'; g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 3) { g.fillStyle = `rgba(0,0,0,${0.05 + 0.06 * Math.abs(Math.sin(y * 0.05))})`; g.fillRect(0, y, S, 3); }
  g.fillStyle = '#e8cfa0'; g.font = '700 40px "JetBrains Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const cell = S / 9, m = cell / 2;
  for (let k = 0; k < 8; k++) {
    const file = 'abcdefgh'[k], rank = String(8 - k), x = m + cell * k + cell / 2 - cell / 2 + cell / 2;
    g.fillText(file, x, S - m / 2); g.fillText(file, x, m / 2); g.fillText(rank, m / 2, x); g.fillText(rank, S - m / 2, x);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; void flip; return t;
}
const sqPos = (i: number) => new THREE.Vector3((i & 7) - 3.5, 0, (i >> 3) - 3.5);

export default function Chess3D({ view, legal, interactive, seat, hint, onAction }: CustomViewProps<View>) {
  const mount = useRef<HTMLDivElement>(null);
  const st = useRef<{ ren?: THREE.WebGLRenderer; scene?: THREE.Scene; cam?: THREE.PerspectiveCamera; pieces: Map<number, { m: THREE.Mesh; t: string; from: THREE.Vector3; to: THREE.Vector3; k: number }>; dying: { m: THREE.Mesh; k: number }[]; marks?: THREE.Group; yaw: number; pitch: number; dist: number; view?: View; sel: number; legal: Action[] }>({ pieces: new Map(), dying: [], yaw: 0, pitch: 1.0, dist: 13.5, sel: -1, legal: [] }).current;
  const [sel, setSel] = useState(-1);
  const [promo, setPromo] = useState<Action[] | null>(null);
  const [noGL, setNoGL] = useState(false);
  st.legal = legal;
  // the board, lights and camera — built once
  useEffect(() => {
    const el = mount.current!;
    let ren: THREE.WebGLRenderer;
    try { ren = new THREE.WebGLRenderer({ antialias: true }); } catch { setNoGL(true); return; }
    ren.setPixelRatio(Math.min(2, devicePixelRatio || 1)); ren.outputColorSpace = THREE.SRGBColorSpace; ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap;
    ren.toneMapping = THREE.ACESFilmicToneMapping; ren.toneMappingExposure = 1.05;
    el.appendChild(ren.domElement); ren.domElement.style.display = 'block'; ren.domElement.style.touchAction = 'none';
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#0d1117');
    const cam = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    scene.add(new THREE.HemisphereLight(0xfff3e0, 0x302418, 1.1));
    const key = new THREE.DirectionalLight(0xfff1d6, 2.6); key.position.set(-5, 11, 6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7 }); key.shadow.bias = -0.0004; scene.add(key);
    const rim = new THREE.DirectionalLight(0x9fc4ff, 0.7); rim.position.set(6, 5, -7); scene.add(rim);
    const light = new THREE.MeshStandardMaterial({ map: woodTexture(true), roughness: 0.55 }), dark = new THREE.MeshStandardMaterial({ map: woodTexture(false), roughness: 0.55 });
    for (let i = 0; i < 64; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.12, 1), ((i >> 3) + (i & 7)) % 2 ? dark : light); m.position.copy(sqPos(i)).setY(-0.06); m.receiveShadow = true; scene.add(m); }
    const frame = new THREE.Mesh(new THREE.BoxGeometry(9, 0.3, 9), [0, 1, 2, 3, 4, 5].map((k) => new THREE.MeshStandardMaterial({ map: k === 2 ? frameTexture(false) : null, color: k === 2 ? '#ffffff' : '#2e1b0f', roughness: 0.5 })));
    frame.position.y = -0.17; frame.receiveShadow = true; scene.add(frame);
    const table = new THREE.Mesh(new THREE.CircleGeometry(18, 48), new THREE.MeshStandardMaterial({ color: '#161b22', roughness: 0.9 })); table.rotation.x = -Math.PI / 2; table.position.y = -0.33; table.receiveShadow = true; scene.add(table);
    const marks = new THREE.Group(); scene.add(marks);
    Object.assign(st, { ren, scene, cam, marks, yaw: seat === 1 ? Math.PI : 0 });
    // walking round the board: drag turns it, the wheel or a pinch zooms; a tap picks a square
    let down: { x: number; y: number; yaw: number; pitch: number; moved: boolean } | null = null;
    const pts = new Map<number, { x: number; y: number }>();
    let pinch = 0;
    const dn = (e: PointerEvent) => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); ren.domElement.setPointerCapture(e.pointerId); if (pts.size === 1) down = { x: e.clientX, y: e.clientY, yaw: st.yaw, pitch: st.pitch, moved: false }; else { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } };
    const mv = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) st.dist = Math.max(7, Math.min(20, st.dist * (pinch / d))); pinch = d; if (down) down.moved = true; return; }
      if (!down) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (Math.hypot(dx, dy) > 6) down.moved = true;
      if (down.moved) { st.yaw = down.yaw - dx * 0.008; st.pitch = Math.max(0.35, Math.min(1.35, down.pitch + dy * 0.006)); }
    };
    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (pts.size) return;
      const d = down; down = null; pinch = 0;
      if (!d || d.moved) return;
      const r = ren.domElement.getBoundingClientRect(), ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cam);
      const hit = new THREE.Vector3();
      if (!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit)) return;
      // pieces stand up, so a tap on a piece's body counts for its square too
      let best = -1, bd = 1e9;
      for (const [, p] of st.pieces) { const hitP = ray.ray.distanceToPoint(p.m.position.clone().setY(0.45)); if (hitP < 0.32 && hitP < bd) { bd = hitP; best = squareOf(p.m.position); } }
      const f = Math.floor(hit.x + 4), rr = Math.floor(hit.z + 4);
      const i = best >= 0 && !(f >= 0 && f < 8 && rr >= 0 && rr < 8 && isDest(rr * 8 + f)) ? best : f >= 0 && f < 8 && rr >= 0 && rr < 8 ? rr * 8 + f : -1;
      if (i >= 0) tap(i);
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); st.dist = Math.max(7, Math.min(20, st.dist * (1 + Math.sign(e.deltaY) * 0.08))); };
    ren.domElement.addEventListener('pointerdown', dn); ren.domElement.addEventListener('pointermove', mv); ren.domElement.addEventListener('pointerup', up); ren.domElement.addEventListener('pointercancel', up); ren.domElement.addEventListener('wheel', wheel, { passive: false });
    let raf = 0, prev = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
      const w = el.clientWidth || 1, h = el.clientHeight || 1;
      ren.setSize(w, h, false); cam.aspect = w / h;
      // keep the whole board in view on narrow screens
      cam.fov = w / h < 0.8 ? 52 : 38; cam.updateProjectionMatrix();
      const d = st.dist * (w / h < 0.8 ? 1.5 : 1);
      cam.position.set(Math.sin(st.yaw) * Math.cos(st.pitch) * d, Math.sin(st.pitch) * d, Math.cos(st.yaw) * Math.cos(st.pitch) * d);
      cam.lookAt(0, 0, 0);
      for (const [, p] of st.pieces) { if (p.k < 1) { p.k = Math.min(1, p.k + dt * 3.2); const e2 = p.k * p.k * (3 - 2 * p.k); p.m.position.lerpVectors(p.from, p.to, e2); p.m.position.y = Math.sin(Math.PI * e2) * (p.from.distanceTo(p.to) > 0.01 ? 0.35 : 0); } }
      st.dying = st.dying.filter((x) => { x.k += dt * 2; x.m.position.y = -x.k * 0.6; (x.m.material as THREE.MeshStandardMaterial).opacity = Math.max(0, 1 - x.k); if (x.k >= 1) { scene.remove(x.m); return false; } return true; });
      ren.render(scene, cam);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ren.dispose(); ren.domElement.remove(); };
  }, []);
  const squareOf = (v: THREE.Vector3) => Math.round(v.z + 3.5) * 8 + Math.round(v.x + 3.5);
  const isDest = (i: number) => st.sel >= 0 && st.legal.some((a) => a.path?.[0] === 's' + st.sel && a.path?.[1] === 's' + i);
  const tap = (i: number) => {
    if (!interactiveRef.current) return;
    const s0 = st.sel;
    if (s0 >= 0) {
      const opts = st.legal.filter((a) => a.path?.[0] === 's' + s0 && a.path?.[1] === 's' + i);
      if (opts.length === 1) { st.sel = -1; setSel(-1); onActionRef.current(opts[0]); return; }
      if (opts.length > 1) { setPromo(opts); return; }
    }
    const mine = st.legal.some((a) => a.path?.[0] === 's' + i);
    st.sel = mine && s0 !== i ? i : -1; setSel(st.sel);
  };
  const interactiveRef = useRef(interactive); interactiveRef.current = interactive;
  const onActionRef = useRef(onAction); onActionRef.current = onAction;
  // pieces follow the position: moved ones glide (with a little hop), captured ones sink away
  useEffect(() => {
    const scene = st.scene; if (!scene) return;
    const pos = view.pos, seen = new Set<number>();
    const ivory = () => new THREE.MeshStandardMaterial({ color: '#f1e6d0', roughness: 0.32, metalness: 0.02, transparent: true });
    const ebony = () => new THREE.MeshStandardMaterial({ color: '#2b2420', roughness: 0.28, metalness: 0.05, transparent: true });
    for (let i = 0; i < 64; i++) {
      const pc = pos.b[i]; if (!pc) continue;
      const id = pos.id[i], t = pc.toLowerCase(), white = pc !== t, to = sqPos(i);
      seen.add(id);
      let p = st.pieces.get(id);
      if (p && p.t !== pc) { scene.remove(p.m); p = undefined; }
      if (!p) {
        const m = new THREE.Mesh(geo(t), white ? ivory() : ebony()); m.castShadow = true; m.receiveShadow = true;
        // knights look sideways across the board, so their profile shows from both ends
        if (t === 'n') m.rotation.y = white ? -Math.PI / 2 : Math.PI / 2;
        m.position.copy(to); scene.add(m);
        p = { m, t: pc, from: to.clone(), to: to.clone(), k: 1 }; st.pieces.set(id, p);
      } else if (p.to.distanceTo(to) > 0.01) { p.from = p.m.position.clone().setY(0); p.to = to; p.k = 0; }
    }
    for (const [id, p] of st.pieces) if (!seen.has(id)) { st.dying.push({ m: p.m, k: 0 }); st.pieces.delete(id); }
    st.view = view; st.sel = -1; setSel(-1); setPromo(null);
  }, [view, st.scene]);
  // square markings: last move, check, the selected piece and where it can go, a hint
  useEffect(() => {
    const marks = st.marks; if (!marks) return;
    marks.clear();
    const flat = (i: number, color: string, op: number, ring = false, r = 0.16) => {
      const g = ring ? new THREE.RingGeometry(0.36, 0.46, 32) : r ? new THREE.CircleGeometry(r, 24) : new THREE.PlaneGeometry(0.96, 0.96);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.copy(sqPos(i)).setY(0.005); marks.add(m);
    };
    if (view.last) for (const i of view.last) flat(i, '#f2e58a', 0.45);
    if (inCheck(view.pos)) flat(kingSq(view.pos.b, view.pos.turn), '#ff3b30', 0.6);
    if (hint?.path) for (const s of hint.path.slice(0, 2)) flat(+s.slice(1), '#58a6ff', 0.5);
    if (sel >= 0) {
      flat(sel, '#3fb950', 0.5);
      for (const a of legal) if (a.path?.[0] === 's' + sel) { const to = +a.path[1].slice(1); view.pos.b[to] ? flat(to, '#3fb950', 0.75, true) : flat(to, '#1a7f37', 0.75, false, 0.15); }
    }
  }, [view, sel, legal, hint, st.marks]);
  if (noGL) return <div class="empty">The 3D board needs WebGL. Choose the flat board in the game options.</div>;
  return (
    <div class="c3-wrap">
      <div class="c3-gl" ref={mount} />
      <div class="c3-tools">
        <button class="btn ghost" onClick={() => { st.yaw += Math.PI; }} title="Turn the board round">↻ Turn board</button>
        <button class="btn ghost" onClick={() => { st.yaw = seat === 1 ? Math.PI : 0; st.pitch = 1.0; st.dist = 13.5; }} title="Back to the usual view">Reset view</button>
      </div>
      {promo && (
        <div class="overlay"><div class="panel center">
          <h2>Promote to</h2>
          <div class="row" style={{ justifyContent: 'center', gap: '8px' }}>
            {promo.map((a) => <button key={a.u} class="btn" onClick={() => { setPromo(null); st.sel = -1; setSel(-1); onAction(a); }}>{a.label || a.u}</button>)}
          </div>
          <button class="btn ghost" style={{ marginTop: '10px' }} onClick={() => setPromo(null)}>Cancel</button>
        </div></div>
      )}
    </div>
  );
}
