import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { local, text, useCanvas, useLoop } from '../../kits/arcade';

const W = 480, H = 800, PR = 18, MR = 32, GOAL = 150, RIM = 14, MAXV = 26;
interface Body { x: number; y: number; vx: number; vy: number }

function AirHockey({ options, sfx, humans, level, onEnd }: GameProps) {
  const { ref, cv } = useCanvas(W, H);
  const two = !!humans[1], target = +options.goals || 7;
  const s = useRef({
    puck: { x: W / 2, y: H / 2, vx: 0, vy: 0 } as Body,
    m: [{ x: W / 2, y: H - 110, vx: 0, vy: 0 }, { x: W / 2, y: 110, vx: 0, vy: 0 }] as Body[],
    aim: [{ x: W / 2, y: H - 110 }, { x: W / 2, y: 110 }],
    score: [0, 0], pause: 0.8, flash: '', over: false, ptr: new Map<number, number>(), serve: 0,
  }).current;
  const [, setT] = useState(0);
  const half = (p: number, y: number) => (p === 0 ? Math.max(H / 2 + MR, Math.min(H - RIM - MR, y)) : Math.max(RIM + MR, Math.min(H / 2 - MR, y)));
  useEffect(() => {
    const el = ref.current!;
    const set = (e: PointerEvent, start: boolean) => {
      const p = local(e, el, W, H);
      if (start) s.ptr.set(e.pointerId, two && p.y < H / 2 ? 1 : 0);
      const who = s.ptr.get(e.pointerId);
      if (who === undefined || (who === 1 && !two)) return;
      s.aim[who] = { x: Math.max(RIM + MR, Math.min(W - RIM - MR, p.x)), y: half(who, p.y) };
    };
    const dn = (e: PointerEvent) => { el.setPointerCapture?.(e.pointerId); set(e, true); };
    const mv = (e: PointerEvent) => { if (s.ptr.has(e.pointerId) || e.pointerType === 'mouse') { if (!s.ptr.has(e.pointerId)) s.ptr.set(e.pointerId, 0); set(e, false); } };
    const up = (e: PointerEvent) => { if (e.pointerType !== 'mouse') s.ptr.delete(e.pointerId); };
    el.addEventListener('pointerdown', dn); el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    return () => { el.removeEventListener('pointerdown', dn); el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
  }, []);

  const reset = (towards: number) => { s.puck = { x: W / 2, y: towards === 0 ? H / 2 + 90 : H / 2 - 90, vx: 0, vy: 0 }; s.pause = 0.9; };
  const ai = (dt: number) => {
    // the computer defends its goal, and strikes when the puck is in its half and slow enough to reach
    const m = s.m[1], p = s.puck, speed = [0, 240, 420, 640][Math.max(1, Math.min(3, level))];
    let tx = W / 2, ty = 90;
    if (p.y < H / 2 + 40) {
      const lead = Math.min(0.25, Math.abs(p.y - m.y) / 900);
      tx = p.x + p.vx * lead * 60; ty = p.y - (p.vy > 4 ? 40 : -20);
      if (p.y < m.y) { tx = p.x + (p.x < W / 2 ? 30 : -30); ty = p.y - 60; } // get back behind the puck
    } else { tx = W / 2 + (p.x - W / 2) * 0.35; ty = 100; }
    const dx = tx - m.x, dy = half(1, ty) - m.y, d = Math.hypot(dx, dy), step = speed * dt;
    s.aim[1] = d > step ? { x: m.x + (dx / d) * step, y: m.y + (dy / d) * step } : { x: tx, y: half(1, ty) };
  };
  useLoop((dt) => {
    const c = cv.current;
    if (!c) return;
    if (!s.over) {
      if (!two) ai(dt);
      // mallets follow their aim; their speed matters when they hit the puck
      for (let k = 0; k < 2; k++) {
        const m = s.m[k], a = s.aim[k], nx = Math.max(RIM + MR, Math.min(W - RIM - MR, a.x)), ny = half(k, a.y);
        m.vx = (nx - m.x) / Math.max(dt * 60, 0.5); m.vy = (ny - m.y) / Math.max(dt * 60, 0.5); m.x = nx; m.y = ny;
      }
      if (s.pause > 0) s.pause -= dt;
      const p = s.puck, sub = 6;
      for (let st = 0; st < sub; st++) {
        p.x += (p.vx * dt * 60) / sub; p.y += (p.vy * dt * 60) / sub;
        for (const m of s.m) {
          const dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy);
          if (d < PR + MR && d > 0) {
            const nx = dx / d, ny = dy / d;
            p.x = m.x + nx * (PR + MR); p.y = m.y + ny * (PR + MR);
            const rel = (p.vx - m.vx) * nx + (p.vy - m.vy) * ny;
            if (rel < 0) { p.vx -= 1.9 * rel * nx; p.vy -= 1.9 * rel * ny; sfx.play('thud', Math.min(0.7, Math.abs(rel) / 20)); }
          }
        }
        const inMouth = Math.abs(p.x - W / 2) < GOAL / 2;
        if (p.x < RIM + PR) { p.x = RIM + PR; p.vx = Math.abs(p.vx) * 0.9; sfx.play('tick', 0.3); }
        if (p.x > W - RIM - PR) { p.x = W - RIM - PR; p.vx = -Math.abs(p.vx) * 0.9; sfx.play('tick', 0.3); }
        if (!inMouth && p.y < RIM + PR) { p.y = RIM + PR; p.vy = Math.abs(p.vy) * 0.9; sfx.play('tick', 0.3); }
        if (!inMouth && p.y > H - RIM - PR) { p.y = H - RIM - PR; p.vy = -Math.abs(p.vy) * 0.9; sfx.play('tick', 0.3); }
        if (p.y < -PR || p.y > H + PR) {
          const scorer = p.y < 0 ? 0 : 1;
          s.score[scorer]++; s.flash = scorer === 0 ? (two ? 'Bottom scores!' : 'Goal!') : two ? 'Top scores!' : 'Computer scores';
          sfx.play(scorer === 0 || two ? 'chime' : 'error', 0.7);
          if (s.score[scorer] >= target) {
            s.over = true; s.flash = two ? (scorer === 0 ? 'Bottom player wins!' : 'Top player wins!') : scorer === 0 ? 'You win!' : 'Computer wins';
            sfx.play(scorer === 0 || two ? 'win' : 'lose');
            setTimeout(() => onEnd({ won: two ? undefined : scorer === 0, score: s.score[0], text: `${s.score[0]} – ${s.score[1]}` }), 1500);
          } else reset(scorer === 0 ? 1 : 0);
          setT((x) => x + 1);
          break;
        }
      }
      const sp = Math.hypot(p.vx, p.vy);
      if (sp > MAXV) { p.vx *= MAXV / sp; p.vy *= MAXV / sp; }
      p.vx *= Math.pow(0.995, dt * 60); p.vy *= Math.pow(0.995, dt * 60);
    }
    draw(c.g);
  });
  const draw = (g: CanvasRenderingContext2D) => {
    g.fillStyle = '#0d1117'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#e8f1fb'; g.fillRect(RIM, RIM, W - 2 * RIM, H - 2 * RIM);
    g.fillStyle = 'rgba(31,111,235,.06)'; for (let y = 30; y < H; y += 24) for (let x = 30; x < W; x += 24) g.fillRect(x, y, 2, 2);
    g.strokeStyle = '#e5534b'; g.lineWidth = 3; g.beginPath(); g.moveTo(RIM, H / 2); g.lineTo(W - RIM, H / 2); g.stroke();
    g.strokeStyle = '#4493f8'; g.beginPath(); g.arc(W / 2, H / 2, 60, 0, 7); g.stroke();
    for (const y of [RIM, H - RIM]) { g.beginPath(); g.arc(W / 2, y, GOAL / 2 + 20, y < H / 2 ? 0 : Math.PI, y < H / 2 ? Math.PI : Math.PI * 2); g.stroke(); }
    g.fillStyle = '#21262d'; g.fillRect(W / 2 - GOAL / 2, 0, GOAL, RIM); g.fillRect(W / 2 - GOAL / 2, H - RIM, GOAL, RIM);
    text(g, String(s.score[1]), W - 40, H / 2 - 22, 30, '#8b949e', 'center'); text(g, String(s.score[0]), W - 40, H / 2 + 44, 30, '#8b949e', 'center');
    const p = s.puck;
    g.fillStyle = 'rgba(0,0,0,.15)'; g.beginPath(); g.arc(p.x + 3, p.y + 4, PR, 0, 7); g.fill();
    g.fillStyle = '#1f2328'; g.beginPath(); g.arc(p.x, p.y, PR, 0, 7); g.fill(); g.strokeStyle = '#57606a'; g.lineWidth = 3; g.beginPath(); g.arc(p.x, p.y, PR - 5, 0, 7); g.stroke();
    s.m.forEach((m, k) => {
      const col = k === 0 ? '#e5534b' : '#1f6feb';
      g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.arc(m.x + 4, m.y + 5, MR, 0, 7); g.fill();
      g.fillStyle = col; g.beginPath(); g.arc(m.x, m.y, MR, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.arc(m.x, m.y, MR * 0.55, 0, 7); g.fill();
      g.fillStyle = col; g.beginPath(); g.arc(m.x, m.y, MR * 0.38, 0, 7); g.fill();
    });
    if (s.flash && (s.pause > 0 || s.over)) text(g, s.flash, W / 2, H / 2 + (s.over ? 0 : 120), 28, '#24292f', 'center');
  };
  return <div class="cg-center"><canvas ref={ref} class="cg-canvas" style={{ aspectRatio: `${W}/${H}`, height: '100%', touchAction: 'none' }} /></div>;
}

const game: ComponentGame = {
  kind: 'component',
  Component: AirHockey,
  localPlayers: true,
  options: [{ key: 'goals', label: 'First to', type: 'select', default: 7, choices: [5, 7, 11].map((v) => ({ value: v, label: String(v) })) }],
  rules: `## Goal
Hit the puck into the other player's goal. First to the chosen number of goals wins.

## How to play
Move your mallet with your finger or the mouse — it stays in your half. A fast mallet hits the puck harder.

**Two players:** choose two people in the setup and play on one screen — each player uses their own half (touch screens track both fingers at once).`,
};
export default game;
