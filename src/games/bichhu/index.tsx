/** Operation Bichhu — a light-gun rail shooter in the spirit of the arcade police shooters: ride the
 *  rail through a bazaar, the docks and a tower, shoot the gangsters before their lock-on rings close,
 *  spare the bystanders, shoot guns out of hands for clean shots, and take down a boss on each stage. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import type { SfxName } from '../../core/audio';
import { useKeys, useLoop } from '../../kits/arcade';
import { GUNS, LIVES, bonus, accuracy, choose, chest, hostile, jump, newGame, probe, reload, step, trigger, type Game, type Ray, type V3 } from './game';
import { STAGES } from './stages';
import type { StageDef } from './world';
import type { Scene } from './scene';

const STEP = 1 / 60, MIN_ASPECT = 1.25, MAX_ASPECT = 2.4;
const SND: Record<string, [SfxName, number]> = {
  empty: ['tick', 0.5], reload: ['reload', 0.8], enemyfire: ['shoot', 0.45], kill: ['thud', 0.55], head: ['pop', 0.6], clean: ['coin', 0.7], hit: ['tick', 0.35],
  civ: ['error', 0.7], ric: ['tick', 0.12], boom: ['boom', 0.8], glass: ['glass', 0.7], pot: ['thud', 0.4], bombshot: ['boom', 0.45], throw: ['whoosh', 0.5],
  gunout: ['zap', 0.4], life: ['chime', 0.6], choose: ['click', 0.5], boss: ['siren', 0.35], bossdown: ['cheer', 0.6], clear: ['win', 0.6], over: ['lose', 0.6],
};
const RING_COL = (k: number) => (k < 0.5 ? '#3fb950' : k < 0.8 ? '#e3b341' : '#f85149');

interface Clear { name: string; acc: number; heads: number; cleans: number; civ: number; kills: number; time: number; b: ReturnType<typeof bonus>; score: number; last: boolean }

function Bichhu({ options, seed, sfx, level, onEnd }: GameProps) {
  const arcade = options.stage === 'arcade' || options.stage === undefined;
  const first = arcade ? 0 : Math.max(0, Math.min(STAGES.length - 1, Number(options.stage) - 1));
  const diff = Math.max(0, Math.min(2, level - 1)), autoReload = options.reload === 'auto';
  const [si, setSi] = useState(first);
  const [card, setCard] = useState<'intro' | 'none' | 'clear' | 'pause' | 'over'>('intro');
  const [run, setRun] = useState(0);
  const [noGL, setNoGL] = useState(false);
  const [, tick] = useState(0);
  const wrap = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null), over = useRef<HTMLCanvasElement>(null);
  const S = useRef({
    g: null as Game | null, st: null as StageDef | null, sc: null as Scene | null, acc: 0, sig: '', introT: 0,
    mouse: { x: -99, y: -99, in: false, touch: false }, firing: false, fireAt: { x: 0, y: 0 }, marks: [] as { x: number; y: number; t: number; hit: boolean }[],
    titleT: 9, title: '', overT: -1, ended: false, continued: false, continues: 0, carry: { score: 0, lives: LIVES[diff] }, hurtT: 9, emptyT: 0, autoT: 0, clear: null as Clear | null, view: { w: 800, h: 500 }, card: 'intro' as string,
  }).current;
  S.card = card;

  // ---- a stage: its layout, its rules and its 3D scene
  useEffect(() => {
    const st = STAGES[si](); S.st = st;
    S.g = newGame(st, diff, seed + si * 101 + run * 7, si === first && !S.continued ? undefined : S.carry);
    S.continued = false;
    S.title = st.title; S.titleT = 0; S.introT = 0; S.overT = -1; S.clear = null;
    setCard('intro');
    let sc: Scene | null = null, dead = false;
    import('./scene').then(({ Scene }) => { if (dead || !box.current) return; try { sc = new Scene(box.current, st); S.sc = sc; fit(); } catch (e) { console.error(e); setNoGL(true); } }).catch(() => setNoGL(true));
    return () => { dead = true; sc?.dispose(); S.sc = null; };
  }, [si, run]);

  // ---- the view keeps a sensible shape: never narrower than 5:4, never wider than 12:5
  const fit = () => {
    const el = wrap.current, b = box.current, c = over.current; if (!el || !b || !c) return;
    const W = el.clientWidth || 800, H = el.clientHeight || 500;
    let w = W, h = H;
    if (W / H < MIN_ASPECT) h = Math.round(W / MIN_ASPECT); else if (W / H > MAX_ASPECT) w = Math.round(H * MAX_ASPECT);
    b.style.width = w + 'px'; b.style.height = h + 'px';
    const dpr = Math.min(2, devicePixelRatio || 1); c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    S.view = { w, h }; S.sc?.resize();
  };
  useEffect(() => { const ro = new ResizeObserver(fit); if (wrap.current) ro.observe(wrap.current); fit(); return () => ro.disconnect(); }, []);

  // ---- shooting
  const jitter = (r: Ray, s: number): Ray => { const d: V3 = [r.d[0] + (Math.random() - 0.5) * 2 * s, r.d[1] + (Math.random() - 0.5) * 2 * s, r.d[2] + (Math.random() - 0.5) * 2 * s], l = Math.hypot(...d); return { o: r.o, d: [d[0] / l, d[1] / l, d[2] / l] }; };
  const shootAt = (x: number, y: number) => {
    const g = S.g, sc = S.sc, st = S.st; if (!g || !sc || !st || S.card === 'pause' || S.card === 'clear') return;
    const base = sc.ray(x, y), gun = GUNS[g.gun], rays: Ray[] = [];
    for (let i = 0; i < gun.pellets; i++) rays.push(gun.spread && (i > 0 || gun.pellets === 1) ? jitter(base, gun.spread) : base);
    const res = trigger(g, st, rays);
    if (res) S.marks.push({ x, y, t: 0, hit: res.some((r) => r.kind === 'actor' || r.kind === 'bomb') });
  };
  const doReload = () => { const g = S.g; if (g && reload(g)) S.emptyT = 0; };
  const local = (e: { clientX: number; clientY: number }) => { const r = box.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, inside: e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom }; };
  const down = (e: PointerEvent) => {
    if (S.card === 'clear' || S.card === 'pause' || !S.g) return;
    if (S.card === 'intro') { setCard('none'); return; }
    const p = local(e);
    S.mouse = { x: p.x, y: p.y, in: p.inside, touch: e.pointerType === 'touch' };
    // off the picture, or the right button: reload, as with a light gun pointed away from the screen
    if (e.button === 2 || !p.inside) { doReload(); return; }
    S.firing = true; S.fireAt = { x: p.x, y: p.y }; shootAt(p.x, p.y);
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* not capturable */ }
  };
  const move = (e: PointerEvent) => { const p = local(e); S.mouse = { x: p.x, y: p.y, in: p.inside, touch: e.pointerType === 'touch' }; if (S.firing) S.fireAt = { x: p.x, y: p.y }; };
  const up = () => { S.firing = false; };
  useKeys((k) => {
    const g = S.g, st = S.st; if (!g || !st) return;
    if (S.card === 'over') { if (k === 'Enter') carryOn(); return; }
    if (k === 'p' || k === 'P' || k === 'Escape') { if (S.card === 'none' || S.card === 'intro') setCard('pause'); else if (S.card === 'pause') setCard('none'); return; }
    if (S.card === 'intro') { setCard('none'); return; }
    if (S.card === 'clear') { if (k === 'Enter' || k === ' ') next(); return; }
    if (S.card !== 'none') return;
    if (k === 'r' || k === 'R' || k === ' ') doReload();
    if (g.phase === 'choose') { if (k === '1' || k === 'ArrowLeft') choose(g, st, true); if (k === '2' || k === 'ArrowRight') choose(g, st, false); }
  });

  // ---- out of lives: carry on from the start of this stage (the score starts again), or stop
  const carryOn = () => { S.carry = { score: 0, lives: LIVES[diff] - 1 }; S.continued = true; S.continues++; setCard('intro'); setRun((r) => r + 1); };
  const giveUp = () => { const g = S.g, st = S.st; if (!g || !st || S.ended) return; S.ended = true; onEnd({ won: false, score: g.score, text: `Down on ${st.name} with ${g.score} points${S.continues ? ` (after ${S.continues} continue${S.continues > 1 ? 's' : ''})` : ''}.` }); };
  // ---- after a stage
  const next = () => {
    const g = S.g, c = S.clear; if (!g || !c) return;
    S.carry = { score: g.score, lives: g.lives };
    if (!c.last) { setSi((i) => i + 1); return; }
    if (!S.ended) { S.ended = true; onEnd({ won: true, score: g.score, text: arcade ? `Operation Bichhu complete: all three stages cleared with ${g.score} points.` : `${c.name} cleared with ${g.score} points.` }); }
  };

  useLoop((dt) => {
    const g = S.g, st = S.st, sc = S.sc; if (!g || !st) return;
    const running = S.card === 'none' || S.card === 'intro';
    if (running) {
      if (S.card === 'intro' && (S.introT += dt) > 2.8) setCard('none');
      S.acc += dt; let n = 0;
      while (S.acc >= STEP && n++ < 6) {
        S.acc -= STEP; step(g, st, STEP);
        if (S.firing && g.gun === 'auto' && g.cool <= 0 && g.ammo > 0) shootAt(S.fireAt.x, S.fireAt.y);
      }
      if (S.acc > STEP * 6) S.acc = 0;
      if (g.ammo === 0 && g.gun === 'pistol' && autoReload) { S.autoT += dt; if (S.autoT > 0.25) { doReload(); S.autoT = 0; } }
      S.titleT += dt; S.hurtT += dt; S.emptyT += dt;
      for (const e of g.events) {
        if (e.startsWith('bang:')) { const k = e.slice(5); sfx.play('gun', k === 'auto' ? 0.5 : k === 'magnum' ? 1 : 0.8); if (k === 'shotgun') sfx.play('boom', 0.3); continue; }
        if (e.startsWith('hurt')) { sfx.play('hurt', 0.85); S.hurtT = 0; continue; }
        if (e.startsWith('title:')) { S.title = e.slice(6); S.titleT = 0; continue; }
        if (e.startsWith('gun:')) { sfx.play('power', 0.6); continue; }
        if (e === 'done') {
          const b = bonus(g.stats, g.lives), sum = b.acc + b.clean + b.lives + b.civ;
          g.score += sum;
          S.clear = { name: st.name, acc: accuracy(g.stats), heads: g.stats.heads, cleans: g.stats.cleans, civ: g.stats.civ, kills: g.stats.kills, time: g.stats.time, b, score: g.score, last: !arcade || si >= STAGES.length - 1 };
          setCard('clear'); continue;
        }
        if (e === 'over') S.overT = 0;
        const s = SND[e]; if (s) sfx.play(s[0], s[1]);
      }
      g.events.length = 0;
      if (S.overT >= 0) { S.overT += dt; if (S.overT > 1.8 && S.card !== 'over') setCard('over'); }
    }
    sc?.sync(g, running ? dt : 0);
    if (sc) draw(g, st, sc, running ? dt : 0);
    const boss = g.boss && g.boss.st !== 'dead' && g.boss.st !== 'gone' ? Math.ceil((g.boss.hp / g.boss.max) * 40) : -1;
    const sig = `${g.score}|${g.lives}|${g.combo}|${g.gun}|${g.ammo}|${boss}|${g.phase === 'choose'}`;
    if (sig !== S.sig) { S.sig = sig; tick((t) => t + 1); }
  });

  // ---- the layer over the picture: rings, warnings, crosshair, popups, flashes
  const draw = (g: Game, st: StageDef, sc: Scene, dt: number) => {
    const c = over.current, x = c?.getContext('2d'); if (!c || !x) return;
    const dpr = c.width / S.view.w, W = S.view.w, H = S.view.h;
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    const T = performance.now() / 1000;
    // lock-on rings: green, yellow, red, and when they close he fires
    for (const a of g.actors) {
      if (!hostile(a) || (a.st !== 'aim' && a.st !== 'fire')) continue;
      const m = chest(a), p = sc.project(m); if (!p.front) continue;
      const ppm = sc.pxPerM(m), k = Math.min(1, a.ring), R = Math.max(14, Math.min(a.k === 'boss' ? 110 : 80, ppm * 0.5)), r = R * (1 + (1 - k) * 1.5);
      const col = a.st === 'fire' ? '#ff4d4d' : RING_COL(k), blink = k > 0.8 && Math.floor(T * 14) % 2 === 0;
      x.lineWidth = 5; x.strokeStyle = 'rgba(0,0,0,.45)'; x.beginPath(); x.arc(p.x, p.y, r, 0, Math.PI * 2); x.stroke();
      x.lineWidth = blink ? 4 : 2.6; x.strokeStyle = col; x.beginPath(); x.arc(p.x, p.y, r, 0, Math.PI * 2); x.stroke();
      for (let i = 0; i < 4; i++) { const an = i * Math.PI / 2 + Math.PI / 4; x.beginPath(); x.moveTo(p.x + Math.cos(an) * r, p.y + Math.sin(an) * r); x.lineTo(p.x + Math.cos(an) * (r - Math.min(10, r * 0.35)), p.y + Math.sin(an) * (r - Math.min(10, r * 0.35))); x.stroke(); }
      x.fillStyle = col; x.beginPath(); x.moveTo(p.x, p.y - r - 9); x.lineTo(p.x - 6, p.y - r - 17); x.lineTo(p.x + 6, p.y - r - 17); x.closePath(); x.fill();
    }
    // bombs in the air: shoot them down
    for (const b of g.thrown) { const p = sc.project([b.x, b.y, b.z]); if (!p.front) continue; const r = 16 + Math.sin(T * 20) * 3; x.strokeStyle = '#ff4d4d'; x.lineWidth = 2.5; x.beginPath(); x.arc(p.x, p.y, r, 0, Math.PI * 2); x.stroke(); x.fillStyle = '#ff4d4d'; x.font = "800 13px 'JetBrains Mono', monospace"; x.textAlign = 'center'; x.fillText('!', p.x, p.y - r - 4); }
    // points and calls floating up
    x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const f of g.fx) {
      if (f.k !== 'text' || !f.text) continue;
      const k = f.t / f.life, p = sc.project([f.x, f.y + k * 0.9, f.z]); if (!p.front) continue;
      x.globalAlpha = Math.max(0, 1 - k * k); x.font = `800 ${f.text.length > 8 ? 15 : 17}px 'JetBrains Mono', monospace`;
      x.lineWidth = 4; x.strokeStyle = 'rgba(0,0,0,.7)'; x.strokeText(f.text, p.x, p.y); x.fillStyle = f.col ?? '#ffffff'; x.fillText(f.text, p.x, p.y);
    }
    x.globalAlpha = 1;
    // where the shots landed (and a dot under a finger)
    S.marks = S.marks.filter((m) => (m.t += dt) < 0.25);
    for (const m of S.marks) { x.strokeStyle = m.hit ? '#ffd166' : 'rgba(255,255,255,.8)'; x.lineWidth = 2; const s = 6 + m.t * 30; x.globalAlpha = 1 - m.t / 0.25; x.beginPath(); x.moveTo(m.x - s, m.y - s); x.lineTo(m.x - s / 2, m.y - s / 2); x.moveTo(m.x + s, m.y - s); x.lineTo(m.x + s / 2, m.y - s / 2); x.moveTo(m.x - s, m.y + s); x.lineTo(m.x - s / 2, m.y + s / 2); x.moveTo(m.x + s, m.y + s); x.lineTo(m.x + s / 2, m.y + s / 2); x.stroke(); }
    x.globalAlpha = 1;
    // the crosshair (for a mouse), red over a target
    if (S.mouse.in && !S.mouse.touch && (S.card === 'none' || S.card === 'intro')) {
      const r = sc.ray(S.mouse.x, S.mouse.y), h = probe(g, st, r), on = (h.kind === 'actor' && h.a?.k !== 'civ') || h.kind === 'bomb' || h.kind === 'prop' || h.kind === 'sign';
      const civ = h.kind === 'actor' && h.a?.k === 'civ', col = civ ? '#58a6ff' : on ? '#ff4d4d' : '#ffffff', mx = S.mouse.x, my = S.mouse.y;
      x.lineWidth = 4; x.strokeStyle = 'rgba(0,0,0,.5)'; cross(x, mx, my); x.lineWidth = 2; x.strokeStyle = col; cross(x, mx, my);
      x.fillStyle = col; x.beginPath(); x.arc(mx, my, 1.8, 0, Math.PI * 2); x.fill();
    }
    // stage titles, the route choice, warnings
    if (S.titleT < 2.6 && S.card !== 'intro') { const a = Math.min(1, S.titleT * 3, (2.6 - S.titleT) * 2); x.globalAlpha = a; banner(x, W / 2, H * 0.3, S.title.toUpperCase(), '#ffd166', 30); x.globalAlpha = 1; }
    if (g.phase === 'choose') banner(x, W / 2, H * 0.84, 'SHOOT A SIGN TO PICK YOUR WAY', '#ffd166', 18);
    if (g.ammo === 0 && g.gun === 'pistol' && g.phase !== 'over' && !autoReload && Math.floor(T * 4) % 2 === 0) banner(x, W / 2, H * 0.62, 'RELOAD!', '#ff4d4d', 30);
    if (g.phase === 'clear') banner(x, W / 2, H * 0.4, 'STAGE CLEAR', '#3fb950', 40);
    if (g.phase === 'over') banner(x, W / 2, H * 0.42, 'GAME OVER', '#ff4d4d', 44);
    // hit: a red flash from the edges
    if (S.hurtT < 0.6) { const a = (1 - S.hurtT / 0.6) * 0.65, gr = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.7); gr.addColorStop(0, 'rgba(220,20,20,0)'); gr.addColorStop(1, `rgba(220,20,20,${a})`); x.fillStyle = gr; x.fillRect(0, 0, W, H); }
    // a cut to somewhere else: through black
    if (g.phase === 'travel' && g.shot.cut) { const k = g.travelT / g.shot.travel; x.fillStyle = `rgba(0,0,0,${Math.max(0, 1 - Math.abs(k - 0.5) * 2.2)})`; x.fillRect(0, 0, W, H); }
  };

  const g = S.g;
  try { if (localStorage.getItem('openplay:e2e')) (window as any).__bc = { g: () => S.g, st: () => S.st, sc: () => S.sc, card: setCard, next, stage: setSi, jump: (i: number) => { if (S.g && S.st) { jump(S.g, S.st, i); S.titleT = 9; } }, shoot: shootAt, step: (s: number) => { const gg = S.g, st = S.st; if (!gg || !st) return; for (let k = 0; k < s * 60; k++) step(gg, st, STEP); } }; } catch { /* storage may be off */ }
  const bossOn = g?.boss && g.boss.st !== 'dead' && g.boss.st !== 'gone';
  const gun = g ? GUNS[g.gun] : GUNS.pistol;
  return (
    <div class="cg-center bc-wrap" ref={wrap} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => { S.mouse.in = false; }} onContextMenu={(e) => e.preventDefault()}>
      <div class="bc-view" ref={box}>
        <canvas class="bc-over" ref={over} />
        {g && <>
          <div class="bc-hud">
            <span class="bc-lives" title="Lives">{Array.from({ length: Math.max(g.lives, 0) }, (_, i) => <Badge key={i} />)}</span>
            <span class="bc-score">{String(g.score).padStart(7, '0')}{g.combo > 1 && <i>×{g.combo}</i>}</span>
            <button class="bc-btn" onPointerDown={(e) => { e.stopPropagation(); setCard('pause'); }} aria-label="Pause">II</button>
          </div>
          {bossOn && <div class="bc-boss"><b>{g.bossName}</b><span><i style={{ width: `${Math.max(0, (g.boss!.hp / g.boss!.max) * 100)}%` }} /></span></div>}
          {g.phase === 'choose' && g.shot.choice && <div class="bc-choice">{g.shot.choice.labels.map((l, i) => <button class="btn" key={l} onPointerDown={(e) => { e.stopPropagation(); if (S.g && S.st) choose(S.g, S.st, i === 0); }}>{i === 0 ? '← ' : ''}{l}{i === 1 ? ' →' : ''}</button>)}</div>}
          <div class={`bc-gun${g.ammo === 0 ? ' empty' : ''}`} onPointerDown={(e) => { e.stopPropagation(); doReload(); }} title="Reload (R, Space, right-click or shoot off the picture)">
            <span class="bc-gname">{gun.name}</span>
            {g.gun === 'pistol' ? <span class="bc-ammo">{Array.from({ length: gun.mag }, (_, i) => <i key={i} class={i < g.ammo ? 'on' : ''} />)}</span> : <span class="bc-count">{g.ammo}</span>}
          </div>
        </>}
        {card === 'intro' && S.st && <div class="bc-card bc-intro"><small>Operation Bichhu</small><h2>{S.st.title}</h2><p>{S.st.brief}</p><p class="bc-hint">{diff === 0 ? 'Easy' : diff === 1 ? 'Normal' : 'Hard'} · tap or click to start</p></div>}
        {card === 'pause' && <div class="overlay" onPointerDown={(e) => e.stopPropagation()}><div class="panel center">
          <h2>Paused</h2>
          <div class="row" style={{ justifyContent: 'center', marginTop: '10px' }}><button class="btn primary" onClick={() => setCard('none')}>Resume</button></div>
          <p class="hb-small" style={{ marginTop: '12px' }}>Click or tap to shoot · reload with right-click, R or Space, by shooting off the picture or by tapping the gun · shoot before a gangster's ring turns red and closes · never hit bystanders · shoot a gun out of a hand for a clean shot · shoot the gun crates · P pauses</p>
        </div></div>}
        {card === 'clear' && S.clear && <div class="overlay" onPointerDown={(e) => e.stopPropagation()}><div class="panel center bc-clear">
          <h2>{S.clear.name} cleared</h2>
          <table>
            <tbody>
              <tr><td>Accuracy</td><td>{S.clear.acc}%</td><td>+{S.clear.b.acc}</td></tr>
              <tr><td>Clean shots</td><td>{S.clear.cleans}</td><td>+{S.clear.b.clean}</td></tr>
              <tr><td>Lives left</td><td>{g?.lives ?? 0}</td><td>+{S.clear.b.lives}</td></tr>
              <tr><td>Bystanders hit</td><td>{S.clear.civ}</td><td>{S.clear.b.civ ? `+${S.clear.b.civ}` : '—'}</td></tr>
              <tr class="muted"><td>Head shots · gangsters down</td><td colSpan={2}>{S.clear.heads} · {S.clear.kills}</td></tr>
              <tr class="muted"><td>Time</td><td colSpan={2}>{Math.floor(S.clear.time / 60)}:{String(Math.floor(S.clear.time % 60)).padStart(2, '0')}</td></tr>
            </tbody>
          </table>
          <p class="bc-total">Score <b>{S.clear.score}</b></p>
          <div class="row" style={{ justifyContent: 'center' }}><button class="btn primary" onClick={next}>{S.clear.last ? 'Finish' : 'Next stage'}</button></div>
        </div></div>}
        {card === 'over' && S.g && <div class="overlay" onPointerDown={(e) => e.stopPropagation()}><div class="panel center">
          <h2>Out of lives</h2>
          <p>Score <b>{S.g.score}</b> on {S.st?.name}</p>
          <p class="muted" style={{ fontSize: '13px' }}>Continue from the start of this stage with fresh lives — your score starts again from nothing.</p>
          <div class="row" style={{ justifyContent: 'center' }}><button class="btn primary" onClick={carryOn}>Continue</button><button class="btn ghost" onClick={giveUp}>End game</button></div>
        </div></div>}
        {noGL && <div class="overlay"><div class="panel center"><h2>3D graphics unavailable</h2><p class="muted">Operation Bichhu needs WebGL, which this device or browser does not offer.</p></div></div>}
      </div>
    </div>
  );
}
function cross(x: CanvasRenderingContext2D, mx: number, my: number) { x.beginPath(); x.arc(mx, my, 11, 0, Math.PI * 2); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { x.moveTo(mx + dx * 6, my + dy * 6); x.lineTo(mx + dx * 17, my + dy * 17); } x.stroke(); }
function banner(x: CanvasRenderingContext2D, cx: number, cy: number, s: string, col: string, size: number) { x.font = `900 ${size}px 'JetBrains Mono', monospace`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = size / 5; x.strokeStyle = 'rgba(0,0,0,.75)'; x.strokeText(s, cx, cy); x.fillStyle = col; x.fillText(s, cx, cy); }
function Badge() { return <svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 2l7 3v6c0 5-3 8.5-7 11-4-2.5-7-6-7-11V5z" fill="#1f6feb" stroke="#ffd166" stroke-width="1.6" /><path d="M12 7.2l1.4 2.9 3.1.4-2.3 2.1.6 3.1-2.8-1.6-2.8 1.6.6-3.1-2.3-2.1 3.1-.4z" fill="#ffd166" /></svg>; }

const game: ComponentGame = {
  kind: 'component',
  Component: Bichhu,
  options: [
    { key: 'stage', label: 'Play', type: 'select', default: 'arcade', choices: [{ value: 'arcade', label: 'Arcade: all three stages' }, { value: '1', label: 'Stage 1 · The Bazaar' }, { value: '2', label: 'Stage 2 · The Docks' }, { value: '3', label: 'Stage 3 · Scorpion Tower' }] },
    { key: 'reload', label: 'Reloading', type: 'select', default: 'manual', choices: [{ value: 'manual', label: 'By hand (arcade style)' }, { value: 'auto', label: 'Automatic' }] },
  ],
  rules: `## Goal
The Bichhu gang has taken over the city. Ride with the police through three stages — a hold-up in the old bazaar, a smuggling run at the docks and the gang's own tower — and bring down the boss at the end of each.

## Shooting
* **Click or tap** where you want to shoot. The camera moves on its own from one spot to the next; the gangsters come out of shops, pop up behind cars and stalls, run in or appear on balconies and roofs.
* When a gangster takes aim a **ring** closes round him: **green**, then **yellow**, then **red**. When it shuts he fires and you lose a life. Shoot him first. A hit spoils his aim; a heavy needs three.
* **Reload** your six-shot pistol with a right-click, **R** or **Space**, by shooting *off* the picture (the dark bands) or by tapping the gun at the bottom right. Or choose automatic reloading before you start.
* **Bombs** thrown at you can be shot out of the air.
* Never hit a **bystander** or a **hostage**: it costs a life and points. A hostage-taker shows only his head and gun hand.

## Points
* 100 a gangster, 150 more for a **head shot**, and points multiply when you down them quickly one after another (up to ×5).
* Shoot the **gun out of a gangster's hand** for a **clean shot**: 400 points — he gives up.
* **Gas cylinders** and red drums explode and take out everyone near them. Glass and clay pots break.
* **Crates with a picture** hold a machine pistol, a shotgun, a magnum or an extra life. A special gun lasts until it is empty or you are hit.
* At the end of each stage you get a bonus for accuracy, clean shots, lives left and for hitting no bystanders.

## Routes
Each stage forks at least once. **Shoot one of the two signs** (or press 1/2 or ←/→) to choose the way.

## Difficulty
Easy, Normal or Hard (set in Settings) changes how quickly the rings close and how many lives you start with: 8, 5 or 4.`,
};
export default game;
