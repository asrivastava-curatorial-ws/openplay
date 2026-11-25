import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { useCanvas, useLoop, local } from '../../kits/arcade';

const B = 740, FRAME = 40, CR = 15.5, SR = 20.5, PR = 25, BASE = 106, BASE_HALF = 235;
interface Disc { x: number; y: number; vx: number; vy: number; r: number; m: number; kind: 'w' | 'b' | 'q' | 's'; out: boolean }
type Phase = 'place' | 'moving' | 'over';
const PCOLS = ['#f4ecd8', '#2b2b2b'];

function setupCoins(): Disc[] {
  const out: Disc[] = [];
  const c = B / 2;
  out.push({ x: c, y: c, vx: 0, vy: 0, r: CR, m: 1, kind: 'q', out: false });
  // inner ring of 6, outer ring of 12, alternating colours
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; out.push({ x: c + Math.cos(a) * CR * 2.05, y: c + Math.sin(a) * CR * 2.05, vx: 0, vy: 0, r: CR, m: 1, kind: k % 2 ? 'b' : 'w', out: false }); }
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2 + Math.PI / 12; out.push({ x: c + Math.cos(a) * CR * 4.05, y: c + Math.sin(a) * CR * 4.05, vx: 0, vy: 0, r: CR, m: 1, kind: k % 2 ? 'w' : 'b', out: false }); }
  return out;
}

/** baseline frame for seat side 0 bottom, 1 right, 2 top, 3 left: returns point on line for t in [-1, 1] and the "forward" direction */
function baseline(side: number, t: number) {
  const c = B / 2, off = B / 2 - BASE;
  const pts = [[c + t * BASE_HALF, c + off], [c + off, c - t * BASE_HALF], [c - t * BASE_HALF, c - off], [c - off, c + t * BASE_HALF]];
  const fw = [[0, -1], [-1, 0], [0, 1], [1, 0]];
  return { x: pts[side][0], y: pts[side][1], fx: fw[side][0], fy: fw[side][1] };
}
const POCKETS = [[0, 0], [B, 0], [0, B], [B, B]].map(([x, y]) => ({ x: x === 0 ? PR * 0.9 : B - PR * 0.9, y: y === 0 ? PR * 0.9 : B - PR * 0.9 }));

function Carrom({ options, seed, sfx, players, humans, level, onEnd, newGame }: GameProps) {
  const np = players >= 4 ? 4 : 2;
  const sides = np === 4 ? [0, 1, 2, 3] : [0, 2];
  const W = B + FRAME * 2;
  const { ref, cv } = useCanvas(W, W);
  const st = useRef({ discs: setupCoins(), striker: null as Disc | null, turn: 0, phase: 'place' as Phase, t: 0, pocketedNow: [] as Disc[], queenPending: -1, queenOwner: -1, scores: [0, 0], msg: 'Place the striker, then pull back to aim', aim: null as null | { x: number; y: number }, botAt: 0 });
  const [, force] = useState(0);

  const reset = () => {
    const s = st.current;
    s.discs = setupCoins(); s.turn = 0; s.phase = 'place'; s.t = 0; s.pocketedNow = []; s.queenPending = -1; s.queenOwner = -1; s.scores = [0, 0]; s.aim = null; s.msg = 'Place the striker, then pull back to aim';
    placeStriker();
    force((x) => x + 1);
  };
  const team = (p: number) => p % 2;
  const placeStriker = () => {
    const s = st.current, b = baseline(sides[s.turn], s.t);
    s.striker = { x: b.x, y: b.y, vx: 0, vy: 0, r: SR, m: 2.7, kind: 's', out: false };
    // keep it off other coins
    for (let tries = 0; tries < 30 && s.discs.some((d) => !d.out && Math.hypot(d.x - s.striker!.x, d.y - s.striker!.y) < d.r + SR); tries++) { s.t = Math.max(-1, Math.min(1, s.t + (tries % 2 ? 0.1 : -0.1) * tries)); const q = baseline(sides[s.turn], s.t); s.striker.x = q.x; s.striker.y = q.y; }
  };
  useEffect(() => { reset(); }, [newGame, seed]);

  const shoot = (vx: number, vy: number) => {
    const s = st.current;
    if (!s.striker || s.phase !== 'place') return;
    s.striker.vx = vx; s.striker.vy = vy; s.phase = 'moving'; s.pocketedNow = []; s.aim = null;
    sfx.play('thud', 0.6);
  };

  const endShot = () => {
    const s = st.current, me = team(s.turn), mine = me === 0 ? 'w' : 'b', theirs = me === 0 ? 'b' : 'w';
    const got = s.pocketedNow;
    const own = got.filter((d) => d.kind === mine).length, foe = got.filter((d) => d.kind === theirs).length, queen = got.some((d) => d.kind === 'q'), foul = s.striker!.out;
    let again = own > 0;
    s.scores = [0, 1].map((t) => s.discs.filter((d) => d.out && d.kind === (t === 0 ? 'w' : 'b')).length) as number[];
    if (queen) { s.queenPending = me; again = true; s.msg = 'Queen pocketed — cover it with one of your coins!'; }
    else if (s.queenPending === me) {
      if (own > 0) { s.msg = 'Queen covered!'; s.queenOwner = me; s.queenPending = -1; }
      else { const q = s.discs.find((d) => d.kind === 'q')!; q.out = false; q.x = B / 2; q.y = B / 2; q.vx = q.vy = 0; s.queenPending = -1; s.msg = 'Queen not covered — back to the centre'; }
    } else if (own) s.msg = own > 1 ? `${own} coins — shoot again` : 'Pocketed — shoot again';
    else s.msg = foe ? 'That was the other side\'s coin' : '';
    if (foul) {
      again = false; s.msg = 'Foul — striker pocketed';
      const back = s.discs.find((d) => d.out && d.kind === mine);
      if (back) { back.out = false; back.x = B / 2 + (Math.random() - 0.5) * 30; back.y = B / 2 + (Math.random() - 0.5) * 30; }
    }
    const left = (k: 'w' | 'b') => s.discs.filter((d) => !d.out && d.kind === k).length;
    for (const t of [0, 1]) {
      const k = t === 0 ? 'w' : 'b';
      if (!left(k)) {
        const queenLeft = !s.discs.find((d) => d.kind === 'q')!.out;
        if (queenLeft && s.queenOwner < 0) { // the queen must be won before the last coin
          const c = s.discs.find((d) => d.out && d.kind === k)!; c.out = false; c.x = B / 2; c.y = B / 2 + 40; s.msg = 'Pocket the queen before your last coin';
          continue;
        }
        s.phase = 'over';
        const pts = left(t === 0 ? 'b' : 'w') + (s.queenOwner === t ? 3 : 0);
        s.msg = `${t === 0 ? 'White' : 'Black'} wins the board (+${pts})`;
        const humanTeams = [...Array(np).keys()].filter((p) => humans[p]).map(team);
        setTimeout(() => onEnd({ won: humanTeams.includes(t), score: pts, text: s.msg }), 800);
        sfx.play('win');
        force((x) => x + 1);
        return;
      }
    }
    if (!again) s.turn = (s.turn + 1) % np;
    s.phase = 'place'; s.t = 0; placeStriker();
    s.botAt = performance.now() + 700;
    force((x) => x + 1);
  };

  useLoop((dt) => {
    const s = st.current, g = cv.current?.g;
    if (s.phase === 'moving') {
      const all = [...s.discs.filter((d) => !d.out), s.striker!].filter((d) => !d.out);
      const steps = 8, h = dt / steps;
      for (let k = 0; k < steps; k++) {
        for (const d of all) {
          d.x += d.vx * h; d.y += d.vy * h;
          const sp = Math.hypot(d.vx, d.vy), dec = 260 * h;
          if (sp <= dec) { d.vx = 0; d.vy = 0; } else { d.vx -= (d.vx / sp) * dec; d.vy -= (d.vy / sp) * dec; }
          if (d.x < d.r) { d.x = d.r; d.vx = Math.abs(d.vx) * 0.72; } if (d.x > B - d.r) { d.x = B - d.r; d.vx = -Math.abs(d.vx) * 0.72; }
          if (d.y < d.r) { d.y = d.r; d.vy = Math.abs(d.vy) * 0.72; } if (d.y > B - d.r) { d.y = B - d.r; d.vy = -Math.abs(d.vy) * 0.72; }
        }
        for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
          const a = all[i], b = all[j], dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy), min = a.r + b.r;
          if (dist >= min || dist === 0) continue;
          const nx = dx / dist, ny = dy / dist, over = (min - dist) / 2;
          a.x -= nx * over; a.y -= ny * over; b.x += nx * over; b.y += ny * over;
          const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          if (rel <= 0) continue;
          const imp = (1.9 * rel) / (1 / a.m + 1 / b.m);
          a.vx -= (imp / a.m) * nx; a.vy -= (imp / a.m) * ny; b.vx += (imp / b.m) * nx; b.vy += (imp / b.m) * ny;
          if (rel > 60) sfx.play('tick', Math.min(0.5, rel / 900));
        }
        for (const d of all) for (const p of POCKETS) if (!d.out && Math.hypot(d.x - p.x, d.y - p.y) < PR * 0.95) {
          d.out = true; d.vx = d.vy = 0;
          if (d.kind !== 's') s.pocketedNow.push(d);
          sfx.play('pop');
        }
      }
      if (all.every((d) => d.out || (d.vx === 0 && d.vy === 0))) endShot();
    } else if (s.phase === 'place' && !humans[s.turn] && performance.now() > s.botAt) botShot();
    if (g) draw(g);
  }, [np]);

  function botShot() {
    const s = st.current, side = sides[s.turn], me = team(s.turn), mine = me === 0 ? 'w' : 'b';
    const targets = s.discs.filter((d) => !d.out && (d.kind === mine || (d.kind === 'q' && s.discs.some((e) => e.out && e.kind === mine))));
    let best: { t: number; vx: number; vy: number; v: number } | null = null;
    const clear = (x1: number, y1: number, x2: number, y2: number, skip: Disc[], rad: number) => s.discs.every((d) => {
      if (d.out || skip.includes(d)) return true;
      const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy, u = Math.max(0, Math.min(1, ((d.x - x1) * dx + (d.y - y1) * dy) / L2));
      return Math.hypot(x1 + dx * u - d.x, y1 + dy * u - d.y) > d.r + rad;
    });
    for (const c of targets) for (const p of POCKETS) {
      const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy);
      const gx = c.x - (dx / d) * (CR + SR), gy = c.y - (dy / d) * (CR + SR); // where the striker must touch the coin
      if (!clear(c.x, c.y, p.x, p.y, [c], CR)) continue;
      for (let t = -1; t <= 1.001; t += 0.1) {
        const b = baseline(side, t), ax = gx - b.x, ay = gy - b.y, ad = Math.hypot(ax, ay);
        if (ax * b.fx + ay * b.fy < ad * 0.15) continue; // must shoot forwards
        const cut = Math.acos(Math.max(-1, Math.min(1, (ax * dx + ay * dy) / (ad * d))));
        if (cut > 1.25) continue;
        if (!clear(b.x, b.y, gx, gy, [c], SR)) continue;
        const v = -cut * 3 - (ad + d) / 400 + (c.kind === 'q' ? 0.5 : 0);
        if (!best || v > best.v) { const power = Math.min(1400, 380 + (ad + d * 1.6) * 0.9); best = { t, vx: (ax / ad) * power, vy: (ay / ad) * power, v }; }
      }
    }
    if (!best) { const b = baseline(side, (Math.random() - 0.5) * 1.6); const tx = B / 2 + (Math.random() - 0.5) * 120 - b.x, ty = B / 2 + (Math.random() - 0.5) * 120 - b.y, d = Math.hypot(tx, ty); best = { t: 0, vx: (tx / d) * 900, vy: (ty / d) * 900, v: 0 }; }
    s.t = best.t; placeStriker();
    const err = level === 1 ? 0.09 : level === 2 ? 0.035 : 0.012, a = Math.atan2(best.vy, best.vx) + (Math.random() - 0.5) * err * 2, sp = Math.hypot(best.vx, best.vy) * (1 + (Math.random() - 0.5) * err * 2);
    shoot(Math.cos(a) * sp, Math.sin(a) * sp);
  }

  function draw(g: CanvasRenderingContext2D) {
    const s = st.current;
    g.save();
    g.fillStyle = '#5b3a1e'; g.fillRect(0, 0, W, W);
    g.translate(FRAME, FRAME);
    const grad = g.createLinearGradient(0, 0, B, B); grad.addColorStop(0, '#f1d9a6'); grad.addColorStop(1, '#e2c286');
    g.fillStyle = grad; g.fillRect(0, 0, B, B);
    g.strokeStyle = '#7a4a24'; g.lineWidth = 2;
    for (const side of [0, 1, 2, 3]) {
      const a = baseline(side, -1), b = baseline(side, 1), nx = -a.fx, ny = -a.fy;
      for (const o of [-11, 11]) { g.beginPath(); g.moveTo(a.x + nx * o, a.y + ny * o); g.lineTo(b.x + nx * o, b.y + ny * o); g.stroke(); }
      for (const e of [a, b]) { g.beginPath(); g.arc(e.x, e.y, 11, 0, Math.PI * 2); g.fillStyle = '#c0392b'; g.fill(); g.stroke(); }
    }
    g.beginPath(); g.arc(B / 2, B / 2, 85, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(B / 2, B / 2, 18, 0, Math.PI * 2); g.strokeStyle = '#c0392b'; g.stroke();
    for (const p of POCKETS) { g.beginPath(); g.arc(p.x, p.y, PR, 0, Math.PI * 2); g.fillStyle = '#1b1b1b'; g.fill(); }
    const disc = (d: Disc) => {
      const col = d.kind === 'w' ? '#f4ecd8' : d.kind === 'b' ? '#2b2b2b' : d.kind === 'q' ? '#c0392b' : '#e8e2f5';
      g.beginPath(); g.arc(d.x + 2, d.y + 3, d.r, 0, Math.PI * 2); g.fillStyle = 'rgba(0,0,0,.25)'; g.fill();
      g.beginPath(); g.arc(d.x, d.y, d.r, 0, Math.PI * 2); g.fillStyle = col; g.fill();
      g.strokeStyle = d.kind === 'b' ? '#000' : '#8a7a5a'; g.lineWidth = 1.5; g.stroke();
      g.beginPath(); g.arc(d.x, d.y, d.r * 0.6, 0, Math.PI * 2); g.strokeStyle = d.kind === 'b' ? '#555' : 'rgba(0,0,0,.25)'; g.stroke();
    };
    s.discs.filter((d) => !d.out).forEach(disc);
    if (s.striker && !s.striker.out) disc(s.striker);
    if (s.aim && s.striker) {
      const dx = s.striker.x - s.aim.x, dy = s.striker.y - s.aim.y;
      g.setLineDash([8, 8]); g.strokeStyle = '#1f6feb'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(s.striker.x, s.striker.y); g.lineTo(s.striker.x + dx * 2, s.striker.y + dy * 2); g.stroke(); g.setLineDash([]);
    }
    g.restore();
    // scores
    g.fillStyle = '#f1e2c0'; g.font = "700 18px 'JetBrains Mono', monospace"; g.textAlign = 'left';
    g.fillText(`White ${s.scores[0]}/9   Black ${s.scores[1]}/9   ${s.phase === 'over' ? '' : `Turn: ${['White', 'Black'][team(s.turn)]}${np === 4 ? ` (player ${s.turn + 1})` : ''}`}`, 14, 26);
    g.textAlign = 'right'; g.fillText(s.msg, W - 14, W - 12);
  }

  const drag = useRef<null | { mode: 'move' | 'aim' }>(null);
  const toBoard = (e: PointerEvent) => { const p = local(e, ref.current!, W, W); return { x: p.x - FRAME, y: p.y - FRAME }; };
  const onDown = (e: PointerEvent) => {
    const s = st.current;
    if (s.phase !== 'place' || !humans[s.turn] || !s.striker) return;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    const p = toBoard(e);
    drag.current = { mode: Math.hypot(p.x - s.striker.x, p.y - s.striker.y) < SR * 1.6 ? 'aim' : 'move' };
    onMove(e);
  };
  const onMove = (e: PointerEvent) => {
    const s = st.current, d = drag.current;
    if (!d || !s.striker) return;
    const p = toBoard(e);
    if (d.mode === 'move') {
      const side = sides[s.turn], a = baseline(side, -1), b = baseline(side, 1);
      const t = side % 2 ? (p.y - a.y) / (b.y - a.y) : (p.x - a.x) / (b.x - a.x);
      s.t = Math.max(-1, Math.min(1, t * 2 - 1)); placeStriker();
    } else s.aim = p;
  };
  const onUp = () => {
    const s = st.current, d = drag.current;
    drag.current = null;
    if (!d || d.mode !== 'aim' || !s.aim || !s.striker) { s.aim = null; return; }
    const dx = s.striker.x - s.aim.x, dy = s.striker.y - s.aim.y, len = Math.hypot(dx, dy);
    s.aim = null;
    if (len < 12) return;
    const f = baseline(sides[s.turn], 0);
    if (dx * f.fx + dy * f.fy < 0) { s.msg = 'Shoot forwards, away from your baseline'; return; }
    const power = Math.min(1500, len * 7.5);
    shoot((dx / len) * power, (dy / len) * power);
  };

  return (
    <div class="arcade" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      <canvas ref={ref} style={{ maxWidth: '100%', maxHeight: '100%', aspectRatio: '1', touchAction: 'none' }} onPointerDown={onDown as any} onPointerMove={onMove as any} onPointerUp={onUp} onPointerCancel={onUp} />
    </div>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: Carrom,
  localPlayers: true,
  rules: `## Goal
Pocket all nine of your coins — and win the red **queen** along the way.

## Shooting
- Drag along your baseline to place the striker. Then press on the striker, pull back like a slingshot and let go to shoot. The further you pull, the harder the shot.
- Pocketing one of your own coins lets you shoot again.

## The queen
You may pocket the queen at any time, but you must **cover** it by pocketing one of your own coins with the same or the next shot — otherwise it goes back to the centre. The queen has to be won before your last coin.

## Fouls
Pocketing the striker costs your turn and one of your pocketed coins goes back to the centre.

The board's winner scores 1 point for each coin the other side still has on the board, plus 3 for the queen. Two players play White against Black; with four, partners sit opposite each other.`,
};
export default game;
