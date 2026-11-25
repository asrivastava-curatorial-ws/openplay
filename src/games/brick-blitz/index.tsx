/** Brick Blitz — a brick buster in the spirit of DX-Ball 2: a set of designed boards, special bricks,
 *  twenty capsules, a ball that keeps getting faster and a paddle you steer with the mouse. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import type { SfxName } from '../../core/audio';
import { disk } from '../../core/store';
import { roundRect, text, useCanvas, useKeys, useLoop } from '../../kits/arcade';
import { BOARDS } from './boards';
import { BALL_R, BH, BW, H, MAX_SPEED, PADDLES, PH, POWERS, PY, W, brickX, brickY, fire, newGame, step, type Brick, type Game } from './engine';

const BEST = 'brick-blitz:best';
const SOUND: Record<string, [SfxName, number]> = {
  wall: ['tick', 0.15], paddle: ['bounce', 0.35], paddleMax: ['chime', 0.3], brick: ['pop', 0.4], multi: ['click', 0.4], ghost: ['chime', 0.35], steel: ['tick', 0.4],
  boom: ['boom', 0.45], boomhit: ['pop', 0.4], power: ['coin', 0.55], bad: ['error', 0.5], zap: ['whoosh', 0.5], launch: ['whoosh', 0.3], shot: ['tick', 0.25],
  lose: ['lose', 0.6], kill: ['boom', 0.7], clear: ['win', 0.6], warp: ['whoosh', 0.7], win: ['win', 0.8],
};
const CLS = { blue: ['#5aa9ff', '#1f4fa8'], red: ['#ff6b6b', '#9b1c1c'], grey: ['#c3c9d1', '#59616b'] } as const;

const bgCache = new Map<number, HTMLCanvasElement>();
function background(board: number) {
  let c = bgCache.get(board);
  if (c) return c;
  c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const hue = (board * 47) % 360;
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, `hsl(${hue},55%,9%)`); bg.addColorStop(1, `hsl(${(hue + 60) % 360},50%,5%)`);
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  let s = board * 977 + 13; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 4; k++) { const x = rnd() * W, y = rnd() * H * 0.8, r = 120 + rnd() * 200; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `hsla(${(hue + k * 40) % 360},80%,55%,.22)`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let k = 0; k < 220; k++) { g.fillStyle = `rgba(255,255,255,${0.2 + rnd() * 0.7})`; const r = rnd() < 0.1 ? 1.3 : 0.6; g.beginPath(); g.arc(rnd() * W, rnd() * H, r, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(1,4,9,.75)'; g.fillRect(0, 0, W, 30);
  g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, 30, W, 1);
  bgCache.set(board, c);
  return c;
}
function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16), f = (v: number) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
function drawBrick(g: CanvasRenderingContext2D, gm: Game, b: Brick, t: number) {
  const x = brickX(b.c), y = brickY(gm, b.r);
  if (b.k === 'ghost' && !b.seen) { if (b.flash > 0) { g.strokeStyle = `rgba(255,214,255,${b.flash * 5})`; g.strokeRect(x + 1, y + 1, BW - 2, BH - 2); } return; }
  let col = b.col;
  if (b.k === 'multi') col = shade('#9aa4b2', -0.18 * (b.hp - 1));
  const gr = g.createLinearGradient(0, y, 0, y + BH); gr.addColorStop(0, shade(col, 0.35)); gr.addColorStop(0.5, col); gr.addColorStop(1, shade(col, -0.35));
  g.fillStyle = gr; g.fillRect(x, y, BW, BH);
  // bevel
  g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(x, y, BW, 2); g.fillRect(x, y, 2, BH);
  g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x, y + BH - 2, BW, 2); g.fillRect(x + BW - 2, y, 2, BH);
  if (b.k === 'steel') {
    g.fillStyle = 'rgba(255,248,200,.8)'; for (const [dx, dy] of [[5, 5], [BW - 5, 5], [5, BH - 5], [BW - 5, BH - 5]]) { g.beginPath(); g.arc(x + dx, y + dy, 1.6, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x + 8 + ((t * 40) % (BW - 16)), y + 3, 3, BH - 6);
  } else if (b.k === 'boom') {
    const p = 0.6 + 0.4 * Math.sin(t * 9 + b.c);
    g.fillStyle = `rgba(255,236,120,${p})`; g.beginPath();
    for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4, rr = k % 2 ? 3 : 7; g.lineTo(x + BW / 2 + Math.cos(a) * rr, y + BH / 2 + Math.sin(a) * rr * 0.8); }
    g.closePath(); g.fill();
  } else if (b.k === 'multi') {
    g.strokeStyle = 'rgba(30,35,45,.75)'; g.lineWidth = 1; g.beginPath();
    if (b.hp < b.max) { g.moveTo(x + 9, y + 2); g.lineTo(x + 15, y + 9); g.lineTo(x + 12, y + 16); }
    if (b.hp < b.max - 1) { g.moveTo(x + 27, y + 2); g.lineTo(x + 23, y + 8); g.lineTo(x + 30, y + 15); }
    g.stroke();
  } else if (b.k === 'ghost') { g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x + BW / 2 - 1, y + 4, 2, BH - 8); g.fillRect(x + BW / 2 - 6, y + BH / 2 - 1, 12, 2); }
  else { g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x + 4, y + 4, BW - 8, 3); }
  if (b.flash > 0) { g.fillStyle = `rgba(255,255,255,${b.flash * 3})`; g.fillRect(x, y, BW, BH); }
}

function render(g: CanvasRenderingContext2D, gm: Game, t: number, best: number, paused: boolean) {
  g.save();
  if (gm.shake > 0) g.translate((Math.random() - 0.5) * gm.shake * 14, (Math.random() - 0.5) * gm.shake * 14);
  g.drawImage(background(gm.board), 0, 0);
  for (const b of gm.bricks) drawBrick(g, gm, b, t);
  // capsules: a pill coloured by class with its name on it
  for (const c of gm.caps) {
    const p = POWERS[c.k], [hi, lo] = CLS[p.cls], w = 40, h = 16;
    const gr = g.createLinearGradient(0, c.y - h / 2, 0, c.y + h / 2); gr.addColorStop(0, hi); gr.addColorStop(1, lo);
    g.fillStyle = 'rgba(0,0,0,.4)'; roundRect(g, c.x - w / 2 + 3, c.y - h / 2 + 4, w, h, 8); g.fill();
    g.fillStyle = gr; roundRect(g, c.x - w / 2, c.y - h / 2, w, h, 8); g.fill();
    g.fillStyle = 'rgba(255,255,255,.5)'; roundRect(g, c.x - w / 2 + 4, c.y - h / 2 + 2, w - 8, 4, 2); g.fill();
    text(g, p.tag, c.x, c.y + 4, p.tag.length > 3 ? 9 : 11, '#fff', 'center', 800);
  }
  g.fillStyle = gm.fire ? '#ffb347' : '#7ee787'; for (const s of gm.shots) g.fillRect(s.x - 1.5, s.y - 10, 3, 12);
  for (const p of gm.parts) { g.globalAlpha = Math.max(0, Math.min(1, p.t * 2)); g.fillStyle = p.c; g.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s); }
  g.globalAlpha = 1;
  // paddle
  const pw = PADDLES[gm.psize], x0 = gm.px - pw / 2;
  const pg = g.createLinearGradient(0, PY, 0, PY + PH); pg.addColorStop(0, '#f0f3f6'); pg.addColorStop(0.5, '#9aa4b2'); pg.addColorStop(1, '#4b5563');
  g.fillStyle = 'rgba(0,0,0,.45)'; roundRect(g, x0 + 3, PY + 4, pw, PH, 6); g.fill();
  g.fillStyle = pg; roundRect(g, x0, PY, pw, PH, 6); g.fill();
  g.fillStyle = gm.grab ? '#7ee787' : '#4493f8'; roundRect(g, x0, PY + 1, 10, PH - 2, 4); g.fill(); roundRect(g, x0 + pw - 10, PY + 1, 10, PH - 2, 4); g.fill();
  if (gm.grab) { g.fillStyle = 'rgba(126,231,135,.35)'; g.fillRect(x0 + 10, PY - 2, pw - 20, 3); }
  if (gm.shoot) { g.fillStyle = gm.ammo > 0 ? '#7ee787' : '#6e7681'; g.fillRect(x0 + 4, PY - 8, 5, 9); g.fillRect(x0 + pw - 9, PY - 8, 5, 9); }
  // balls
  const r = BALL_R[gm.bsize];
  for (const b of gm.balls) {
    if (gm.fire) { b.trail.forEach(([x, y], k) => { g.fillStyle = `rgba(255,${120 + k * 20},40,${0.12 + k * 0.08})`; g.beginPath(); g.arc(x + (Math.random() - 0.5) * 3, y, r * (0.6 + k * 0.1), 0, 7); g.fill(); }); }
    else if (gm.speed > MAX_SPEED * 0.85) b.trail.forEach(([x, y], k) => { g.fillStyle = `rgba(200,220,255,${k * 0.05})`; g.beginPath(); g.arc(x, y, r * 0.8, 0, 7); g.fill(); });
    if (gm.thru) { g.fillStyle = 'rgba(126,231,135,.3)'; g.beginPath(); g.arc(b.x, b.y, r + 5, 0, 7); g.fill(); }
    const bg = g.createRadialGradient(b.x - r * 0.35, b.y - r * 0.4, r * 0.1, b.x, b.y, r);
    if (gm.fire) { bg.addColorStop(0, '#fff7c2'); bg.addColorStop(0.5, '#ffb347'); bg.addColorStop(1, '#d9480f'); }
    else { bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.45, '#d0d7de'); bg.addColorStop(1, '#57606a'); }
    g.fillStyle = bg; g.beginPath(); g.arc(b.x, b.y, r, 0, 7); g.fill();
  }
  // top bar
  text(g, gm.score.toLocaleString('en-IN'), 12, 21, 16, '#ffd54f', 'left', 800);
  text(g, `${gm.board + 1}/${BOARDS.length} · ${BOARDS[gm.board].name}`, W / 2, 20, 12, '#c9d1d9', 'center', 700);
  for (let k = 0; k < Math.min(6, gm.lives - 1); k++) { g.fillStyle = '#9aa4b2'; roundRect(g, W - 30 - k * 26, 11, 22, 7, 3); g.fill(); }
  let ix = 12;
  const flags: [boolean, string, string][] = [[gm.fire, 'FIRE', '#ffb347'], [gm.thru, 'THRU', '#7ee787'], [gm.grab, 'GRAB', '#7ee787'], [gm.shoot, 'GUNS', '#7ee787'], [gm.falling, 'FALL', '#ff7b72']];
  for (const [on, s, c] of flags) if (on) { text(g, s, ix, H - 10, 10, c, 'left', 800); ix += 38; }
  text(g, `HIGH ${Math.max(best, gm.score).toLocaleString('en-IN')}`, W - 12, H - 10, 10, '#8b949e', 'right', 700);
  if (gm.bannerT > 0) { g.globalAlpha = Math.min(1, gm.bannerT * 2); text(g, gm.banner, W / 2, H * 0.62, 22, '#e6edf3', 'center', 800); g.globalAlpha = 1; }
  if (gm.balls.some((b) => b.stuck !== null) && !gm.grab && gm.bannerT <= 0) text(g, 'Click, tap or press Space to launch', W / 2, H * 0.62, 14, 'rgba(230,237,243,.7)', 'center', 700);
  if (paused) { g.fillStyle = 'rgba(1,4,9,.65)'; g.fillRect(0, 0, W, H); text(g, 'PAUSED', W / 2, H / 2, 32, '#e6edf3', 'center', 800); }
  g.restore();
}

function BrickBlitz({ seed, sfx, onEnd, newGame: fresh }: GameProps) {
  const { ref, cv } = useCanvas(W, H);
  const st = useRef({ g: newGame(seed), target: W / 2, ended: false, paused: false }).current;
  const [best, setBest] = useState(() => disk.get(BEST, 0));
  const [paused, setPaused] = useState(false);
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } st.g = newGame(seed + Date.now()); st.ended = false; }, [fresh]);
  const pause = (p: boolean) => { st.paused = p; setPaused(p); };
  const keys = useKeys((k) => {
    if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W') { if (!st.paused) fire(st.g); }
    if (k === 'p' || k === 'P' || k === 'Escape') pause(!st.paused);
  });
  useEffect(() => {
    const el = ref.current!;
    const x = (e: PointerEvent) => { const r = el.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * W; };
    const mv = (e: PointerEvent) => { st.target = x(e); };
    const dn = (e: PointerEvent) => { st.target = x(e); if (!st.paused) fire(st.g); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerdown', dn);
    return () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerdown', dn); };
  }, []);
  useLoop((dt, now) => {
    const c = cv.current, g = st.g;
    if (!c) return;
    if (!st.paused) {
      const k = keys.current, left = k.has('ArrowLeft') || k.has('a') || k.has('A'), right = k.has('ArrowRight') || k.has('d') || k.has('D');
      step(g, dt, { px: st.target, left, right });
      if (left || right) st.target = g.px;
      for (const e of new Set(g.events)) { const s = SOUND[e]; if (s) sfx.play(s[0], s[1]); }
      g.events.length = 0;
    }
    render(c.g, g, now, best, st.paused);
    if (g.over && !st.ended) {
      st.ended = true;
      const was = disk.get(BEST, 0);
      if (g.score > was) { disk.set(BEST, g.score); setBest(g.score); }
      setTimeout(() => onEnd({ won: g.won, score: g.score, text: g.won ? `You cleared all ${BOARDS.length} boards!` : `Reached board ${g.board + 1} of ${BOARDS.length} · ${BOARDS[g.board].name}` }), 1400);
    }
  });
  return (
    <>
      <div class="cg-center"><canvas ref={ref} class="cg-canvas" style={{ aspectRatio: `${W}/${H}`, height: '100%', cursor: 'none', touchAction: 'none' }} /></div>
      <div class="pad"><button class="btn" onClick={() => pause(!paused)}>{paused ? 'Resume' : 'Pause'}</button></div>
    </>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: BrickBlitz,
  rules: `## Goal
Clear every breakable brick to move on to the next board — there are ${BOARDS.length} boards in the set. Lose the last ball in play and you lose a paddle; the game ends when the paddles run out or you finish the set.

## Controls
Steer the paddle with the mouse or your finger (or ← → / A D). Click, tap or press **Space** to launch the ball, release a grabbed ball or fire the guns. **P** pauses. Hitting the ball while the paddle is moving bends its path; the paddle's ends give the sharpest angles.

## Bricks
Plain bricks break in one hit. **Silver** bricks take two to four hits and crack as you hit them. **Gold** bricks are unbreakable — only Thru Brick or Zap Bricks clear them (and if nothing breaks for a long while they give way). **Red** bricks with a spark explode and destroy everything around them, setting off other explosive bricks. **Invisible** bricks only show up when the ball hits them.

## Capsules
Blue ones mostly help: Thru Brick, Fireball (every brick you hit explodes), Shooting Paddle (three shots, then reload), Grab Paddle, Set Off Exploding, Expand Exploding, Zap Bricks, Slow Ball, Level Warp and Extra Life. Red ones hurt: Kill Paddle, Fast Ball, Shrink Ball, Super Shrink and Falling Bricks. Grey ones depend on the moment: Expand Paddle, Shrink Paddle, Split Ball, Mega Ball and Eight Ball.

## Scoring
A brick is worth 10 points, rising to 40 the faster the ball and the smaller the ball and paddle. Bricks destroyed by explosions, the fireball or the guns score 8; each hit on a silver brick before it breaks scores 2; every capsule caught scores 50. The ball speeds up the longer it stays in play.`,
};
export default game;
