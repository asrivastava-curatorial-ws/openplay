import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { rng } from '../../core/rng';
import { local, roundRect, text, useCanvas, useKeys, useLoop } from '../../kits/arcade';

const W = 480, H = 720, COLS = 12, BW = 37, BH = 17, GAP = 2, TOP = 70, LEFT = (W - COLS * (BW + GAP) + GAP) / 2;
const ROWCOL = ['#e5534b', '#f0883e', '#e3b341', '#3fb950', '#39c5cf', '#4493f8', '#a371f7', '#db61a2'];
type PType = 'wide' | 'narrow' | 'multi' | 'slow' | 'fire' | 'laser' | 'catch' | 'life';
const POWER: Record<PType, [string, string]> = { wide: ['W', '#3fb950'], narrow: ['N', '#f85149'], multi: ['M', '#4493f8'], slow: ['S', '#39c5cf'], fire: ['F', '#f0883e'], laser: ['L', '#db61a2'], catch: ['C', '#e3b341'], life: ['+', '#a371f7'] };

interface Brick { x: number; y: number; hp: number; max: number; col: string; kind: 'n' | 'metal' | 'boom' }
interface Ball { x: number; y: number; vx: number; vy: number; stuck: number | null }
interface Drop { x: number; y: number; t: PType }

/** level layouts: patterns of brick strength by row and column, harder as levels go up */
function makeLevel(n: number, f: () => number): Brick[] {
  const rows = Math.min(12, 6 + Math.floor(n / 2)), out: Brick[] = [];
  const pat = n % 8;
  for (let r = 0; r < rows; r++) for (let c = 0; c < COLS; c++) {
    const m = Math.min(c, COLS - 1 - c);
    let on = true;
    if (pat === 1) on = m >= rows - 1 - r - 5 || r < 2;                   // pyramid
    if (pat === 2) on = (r + c) % 2 === 0;                                 // checkers
    if (pat === 3) on = Math.abs(r - rows / 2) + Math.abs(c - 5.5) < rows / 2 + 3; // diamond
    if (pat === 4) on = r % 3 !== 2;                                       // stripes
    if (pat === 5) on = c % 4 !== 1 || r === 0;                            // columns
    if (pat === 6) on = f() < 0.72 && (m > 0 || r % 2 === 0);              // scattered
    if (pat === 7) on = !(r > 1 && r < rows - 2 && m > 2);                 // frame
    if (!on) continue;
    const tough = 1 + Math.floor(n / 4) + (r < 2 ? 1 : 0);
    const metal = n > 2 && pat === 7 && r === rows - 1 && m % 3 === 0;
    const boom = !metal && f() < 0.04 + n * 0.003;
    const hp = metal ? 99 : boom ? 1 : Math.min(4, Math.max(1, tough - Math.floor(r / 4)));
    out.push({ x: LEFT + c * (BW + GAP), y: TOP + r * (BH + GAP), hp, max: hp, col: ROWCOL[(r + Math.floor(n / 3)) % ROWCOL.length], kind: metal ? 'metal' : boom ? 'boom' : 'n' });
  }
  return out;
}

function BrickBlitz({ seed, sfx, onEnd }: GameProps) {
  const { ref, cv } = useCanvas(W, H);
  const f = useRef(rng({ seed }).f).current;
  const s = useRef({
    level: 1, bricks: makeLevel(1, f), balls: [] as Ball[], drops: [] as Drop[], shots: [] as { x: number; y: number }[], parts: [] as { x: number; y: number; vx: number; vy: number; t: number; c: string }[],
    px: W / 2, pw: 84, lives: 3, score: 0, speed: 5.2, power: {} as Partial<Record<PType, number>>, paused: false, over: false, msg: 'Tap or press Space to launch', msgT: 2, laserT: 0, keysX: 0,
  }).current;
  const [, setTick] = useState(0);
  const serve = () => { s.balls = [{ x: s.px, y: H - 60, vx: 0, vy: 0, stuck: 0 }]; };
  useEffect(() => { serve(); }, []);
  const launch = () => { for (const b of s.balls) if (b.stuck !== null) { const a = -Math.PI / 2 + (b.stuck / s.pw) * 1.2; b.vx = Math.cos(a) * s.speed; b.vy = Math.sin(a) * s.speed; b.stuck = null; } s.msg = ''; };
  const keys = useKeys((k) => {
    if (k === ' ' || k === 'ArrowUp') launch();
    if (k === 'p' || k === 'P' || k === 'Escape') { s.paused = !s.paused; setTick((t) => t + 1); }
  });
  useEffect(() => {
    const el = ref.current!;
    const mv = (e: PointerEvent) => { if (!s.paused) s.px = Math.max(s.pw / 2, Math.min(W - s.pw / 2, local(e, el, W, H).x)); };
    const dn = (e: PointerEvent) => { mv(e); if (s.balls.some((b) => b.stuck !== null)) launch(); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerdown', dn);
    return () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerdown', dn); };
  }, []);
  const burst = (x: number, y: number, c: string, n = 8) => { for (let k = 0; k < n; k++) s.parts.push({ x, y, vx: (f() - 0.5) * 6, vy: (f() - 0.5) * 6, t: 0.6, c }); };
  const hit = (br: Brick, i: number) => {
    if (br.kind === 'metal') { sfx.play('tick', 0.4); return; }
    br.hp--;
    if (br.hp > 0) { sfx.play('bounce', 0.4); s.score += 5; return; }
    s.bricks.splice(i, 1); s.score += 10 * br.max * s.level; sfx.play('pop', 0.45); burst(br.x + BW / 2, br.y + BH / 2, br.col);
    if (f() < 0.13) { const ts = Object.keys(POWER) as PType[]; s.drops.push({ x: br.x + BW / 2, y: br.y + BH / 2, t: ts[Math.floor(f() * ts.length)] }); }
    if (br.kind === 'boom') {
      sfx.play('boom', 0.5);
      for (let j = s.bricks.length - 1; j >= 0; j--) { const o = s.bricks[j]; if (o.kind !== 'metal' && Math.abs(o.x - br.x) <= BW + GAP + 1 && Math.abs(o.y - br.y) <= BH + GAP + 1) { s.bricks.splice(j, 1); s.score += 10 * s.level; burst(o.x + BW / 2, o.y + BH / 2, o.col, 5); } }
    }
  };
  const apply = (t: PType) => {
    sfx.play('coin', 0.6);
    if (t === 'life') { s.lives++; return; }
    if (t === 'multi') { const extra: Ball[] = []; for (const b of s.balls.slice(0, 3)) for (const a of [-0.5, 0.5]) { const sp = Math.hypot(b.vx, b.vy) || s.speed, ang = Math.atan2(b.vy || -1, b.vx) + a; extra.push({ x: b.x, y: b.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, stuck: null }); } s.balls.push(...extra); return; }
    if (t === 'wide') { s.pw = 124; delete s.power.narrow; }
    if (t === 'narrow') { s.pw = 56; delete s.power.wide; }
    if (t === 'slow') for (const b of s.balls) { b.vx *= 0.7; b.vy *= 0.7; }
    s.power[t] = 14;
  };

  useLoop((dt) => {
    const c = cv.current;
    if (!c) return;
    if (!s.paused && !s.over) {
      const k = keys.current, dir = (k.has('ArrowRight') || k.has('d') ? 1 : 0) - (k.has('ArrowLeft') || k.has('a') ? 1 : 0);
      if (dir) s.px = Math.max(s.pw / 2, Math.min(W - s.pw / 2, s.px + dir * 520 * dt));
      for (const key of Object.keys(s.power) as PType[]) { s.power[key]! -= dt; if (s.power[key]! <= 0) { delete s.power[key]; if (key === 'wide' || key === 'narrow') s.pw = 84; } }
      if (s.power.laser) { s.laserT -= dt; if (s.laserT <= 0) { s.laserT = 0.35; s.shots.push({ x: s.px - s.pw / 2 + 6, y: H - 48 }, { x: s.px + s.pw / 2 - 6, y: H - 48 }); sfx.play('tick', 0.2); } }
      const steps = 3, frame = dt * 60;
      for (const b of s.balls) {
        if (b.stuck !== null) { b.x = s.px + b.stuck; b.y = H - 58; continue; }
        for (let st = 0; st < steps; st++) {
          b.x += (b.vx * frame) / steps; b.y += (b.vy * frame) / steps;
          if (b.x < 8) { b.x = 8; b.vx = Math.abs(b.vx); } if (b.x > W - 8) { b.x = W - 8; b.vx = -Math.abs(b.vx); } if (b.y < 8) { b.y = 8; b.vy = Math.abs(b.vy); }
          // paddle: the bounce angle depends on where the ball lands
          if (b.vy > 0 && b.y > H - 58 && b.y < H - 40 && Math.abs(b.x - s.px) < s.pw / 2 + 7) {
            const off = (b.x - s.px) / (s.pw / 2), sp = Math.min(11, Math.hypot(b.vx, b.vy) * 1.01), ang = -Math.PI / 2 + off * 1.05;
            b.vx = Math.cos(ang) * sp; b.vy = Math.sin(ang) * sp; b.y = H - 58;
            sfx.play('bounce', 0.3);
            if (s.power.catch) b.stuck = b.x - s.px;
          }
          for (let i = s.bricks.length - 1; i >= 0; i--) {
            const br = s.bricks[i];
            if (b.x + 7 < br.x || b.x - 7 > br.x + BW || b.y + 7 < br.y || b.y - 7 > br.y + BH) continue;
            if (!s.power.fire || br.kind === 'metal') {
              const ox = Math.min(b.x + 7 - br.x, br.x + BW - (b.x - 7)), oy = Math.min(b.y + 7 - br.y, br.y + BH - (b.y - 7));
              if (ox < oy) { b.vx = b.x < br.x + BW / 2 ? -Math.abs(b.vx) : Math.abs(b.vx); } else { b.vy = b.y < br.y + BH / 2 ? -Math.abs(b.vy) : Math.abs(b.vy); }
            }
            hit(br, i);
            if (!s.power.fire) break;
          }
        }
        // never let the ball travel almost flat
        if (Math.abs(b.vy) < 1.2) b.vy = b.vy < 0 ? -1.2 : 1.2;
      }
      s.balls = s.balls.filter((b) => b.y < H + 20);
      for (const sh of s.shots) { sh.y -= 600 * dt; const i = s.bricks.findIndex((br) => sh.x > br.x && sh.x < br.x + BW && sh.y > br.y && sh.y < br.y + BH); if (i >= 0) { hit(s.bricks[i], i); sh.y = -99; } }
      s.shots = s.shots.filter((sh) => sh.y > 0);
      for (const d of s.drops) { d.y += 150 * dt; if (d.y > H - 58 && d.y < H - 36 && Math.abs(d.x - s.px) < s.pw / 2 + 12) { apply(d.t); d.y = H + 99; } }
      s.drops = s.drops.filter((d) => d.y < H + 20);
      for (const p of s.parts) { p.x += p.vx; p.y += p.vy; p.vy += 0.2; p.t -= dt; }
      s.parts = s.parts.filter((p) => p.t > 0);
      if (!s.balls.length) {
        s.lives--; sfx.play('lose', 0.6); s.power = {}; s.pw = 84;
        if (s.lives <= 0) { s.over = true; s.msg = 'Game over'; setTimeout(() => onEnd({ score: s.score, text: `Score ${s.score} · reached level ${s.level}` }), 1200); }
        else { serve(); s.msg = 'Tap to launch'; }
      }
      if (!s.bricks.some((b) => b.kind !== 'metal')) {
        s.level++; s.score += 500; s.bricks = makeLevel(s.level, f); s.drops = []; s.shots = []; s.power = {}; s.pw = 84; s.speed = Math.min(8, 5.2 + s.level * 0.18);
        serve(); s.msg = `Level ${s.level}`; sfx.play('win', 0.5);
      }
    }
    draw(c.g);
  });

  const draw = (g: CanvasRenderingContext2D) => {
    const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, '#0d1117'); grd.addColorStop(1, '#161b22');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    text(g, `SCORE ${s.score}`, 14, 30, 16, '#e6edf3'); text(g, `LEVEL ${s.level}`, W / 2, 30, 16, '#8b949e', 'center');
    for (let k = 0; k < s.lives; k++) { g.fillStyle = '#e5534b'; g.beginPath(); g.arc(W - 20 - k * 20, 24, 6, 0, 7); g.fill(); }
    let px = 14; for (const [t, left] of Object.entries(s.power)) { const [l, col] = POWER[t as PType]; g.fillStyle = col; roundRect(g, px, 40, 22, 14, 4); g.fill(); text(g, l, px + 11, 51, 11, '#0d1117', 'center'); g.fillStyle = col; g.fillRect(px, 56, 22 * Math.min(1, left! / 14), 2); px += 28; }
    for (const br of s.bricks) {
      const shade = br.kind === 'metal' ? '#8b949e' : br.kind === 'boom' ? '#ff7b72' : br.col;
      g.globalAlpha = br.kind === 'n' ? 0.45 + (0.55 * br.hp) / br.max : 1;
      g.fillStyle = shade; roundRect(g, br.x, br.y, BW, BH, 3); g.fill();
      g.globalAlpha = 1;
      g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(br.x + 2, br.y + 2, BW - 4, 4);
      if (br.kind === 'boom') { g.fillStyle = '#0d1117'; g.beginPath(); g.arc(br.x + BW / 2, br.y + BH / 2 + 1, 5, 0, 7); g.fill(); g.strokeStyle = '#0d1117'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(br.x + BW / 2 + 3, br.y + BH / 2 - 3); g.lineTo(br.x + BW / 2 + 6, br.y + 3); g.stroke(); }
      if (br.kind === 'n' && br.max > 1) text(g, String(br.hp), br.x + BW / 2, br.y + 13, 10, 'rgba(0,0,0,.55)', 'center');
    }
    for (const d of s.drops) { const [l, col] = POWER[d.t]; g.fillStyle = col; roundRect(g, d.x - 15, d.y - 8, 30, 16, 8); g.fill(); text(g, l, d.x, d.y + 5, 12, '#0d1117', 'center'); }
    g.fillStyle = '#ff7b72'; for (const sh of s.shots) g.fillRect(sh.x - 1.5, sh.y - 8, 3, 10);
    for (const p of s.parts) { g.globalAlpha = Math.max(0, p.t / 0.6); g.fillStyle = p.c; g.fillRect(p.x, p.y, 3, 3); } g.globalAlpha = 1;
    // paddle
    const pg = g.createLinearGradient(0, H - 50, 0, H - 36); pg.addColorStop(0, '#c9d1d9'); pg.addColorStop(1, '#6e7681');
    g.fillStyle = pg; roundRect(g, s.px - s.pw / 2, H - 50, s.pw, 14, 7); g.fill();
    if (s.power.laser) { g.fillStyle = '#db61a2'; g.fillRect(s.px - s.pw / 2 + 3, H - 56, 6, 8); g.fillRect(s.px + s.pw / 2 - 9, H - 56, 6, 8); }
    for (const b of s.balls) { g.fillStyle = s.power.fire ? '#f0883e' : '#fff'; g.beginPath(); g.arc(b.x, b.y, 7, 0, 7); g.fill(); if (s.power.fire) { g.fillStyle = 'rgba(240,136,62,.3)'; g.beginPath(); g.arc(b.x, b.y, 12, 0, 7); g.fill(); } }
    if (s.msg) text(g, s.msg, W / 2, H / 2 + 80, 22, '#e6edf3', 'center');
    if (s.paused) { g.fillStyle = 'rgba(1,4,9,.65)'; g.fillRect(0, 0, W, H); text(g, 'PAUSED', W / 2, H / 2, 32, '#e6edf3', 'center'); }
  };

  return (
    <>
      <div class="cg-center"><canvas ref={ref} class="cg-canvas" style={{ aspectRatio: `${W}/${H}`, height: '100%', cursor: 'none' }} /></div>
      <div class="pad"><button class="btn" onClick={() => { s.paused = !s.paused; setTick((t) => t + 1); }}>{s.paused ? 'Resume' : 'Pause'}</button></div>
    </>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: BrickBlitz,
  rules: `## Goal
Break every brick with the ball and keep the ball in play. Clear a wall to go to the next level.

## Controls
Move the paddle with the mouse, your finger or ← →. Launch with a tap, a click or **Space**. **P** pauses.

## Bricks
Darker bricks take more hits (the number shows how many), grey metal ones cannot be broken, and bright red bricks with a bomb explode and take their neighbours with them.

## Capsules
**W** wide paddle · **N** narrow paddle · **M** more balls · **S** slower ball · **F** fireball (smashes through) · **L** lasers · **C** catch the ball · **+** extra life.`,
};
export default game;
