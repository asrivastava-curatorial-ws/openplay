/** What Topchi looks like: carts with cannons on hills that can be shot to pieces. The flight of a shot is
 *  replayed from fly(), so every device shows exactly the same thing. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import '@fontsource/modak/400.css';
import '@fontsource/baloo-2/800.css';
import './style.css';
import type { CustomViewProps } from '../../core/types';
import { disk } from '../../core/store';
import { useLoop } from '../../kits/arcade';
import { blip, hush, run } from '../../kits/chip';
import { CREAM, FONT, INK, SHOUT, disc, line, mix, newCanvas, part, shade, type C } from '../jugaad-jets/art';
import { themeOf } from '../jugaad-jets/scenery';
import { shout } from '../jugaad-jets/fx';
import { CELL, GRAV, SPEED, H, N, W, WEAPONS, WK, canGo, has, muzzle, replay, slope, top, wep, type Flight, type Gun, type LandK, type S, type WeaponK } from './engine';

export const COL = ['#ffd23f', '#39c5cf', '#f85149', '#7ee787', '#db61a2', '#f0883e', '#a371f7', '#d0d7de'], TEAMS = ['#58a6ff', '#ff7b72'];
const EARTH: Record<LandK, [string, string, string]> = { chai: ['#a56a3c', '#5c3722', '#7fb548'], kabaad: ['#6d5868', '#3a2c42', '#e39a45'], chhat: ['#c2654f', '#7a3448', '#ffe3b0'], jantar: ['#5a8a58', '#2c4a3e', '#f6e3a0'], baoli: ['#dc9f5a', '#9c5f35', '#f9dea6'], junction: ['#7b8497', '#474d60', '#cfd8e3'] };

/** eight carts; the ground is at y = 0, the cannon turns about (0, -15) */
const CARTS: ((c: C) => void)[] = [
  (c) => { part(c, 'M-22 -6v-10q0 -14 14 -15h14q10 0 14 11l3 8v6z', '#ffd23f'); part(c, 'M-23 -12h45l2 6h-47z', '#3fa34d', { w: 2.4 }); part(c, 'M6 -27q8 1 11 10h-11z', '#bfe6e2', { w: 2 }); },
  (c) => { part(c, 'M-24 -6v-17h30v17z', '#e4572e'); part(c, 'M6 -6v-25h12q5 0 5 6v19z', '#2a9d8f'); part(c, 'M10 -27h8q3 0 3 4v5h-11z', '#bfe6e2', { w: 2 }); line(c, 'M-20 -18h22M-20 -12h22', 2, '#ffd23f'); },
  (c) => { part(c, 'M-20 -8v-9q0 -4 5 -4h13l3 -12h10q4 0 4 4v21z', '#d7263d'); part(c, 'M5 -28h8v9h-10z', '#bfe6e2', { w: 2 }); part(c, 'M-16 -21v-9h4v9z', '#6f7787', { w: 2 }); },
  (c) => { part(c, 'M-22 -7q-2 -12 8 -12h8l3 6h8l4 -14h5l-2 20z', '#48bfa9'); part(c, 'M-18 -19q0 -5 5 -5h8q3 0 3 5z', '#3b3148', { w: 2 }); disc(c, 13, -25, 3.5, '#fff3b0', 2); },
  (c) => { part(c, 'M-25 -10h48v6h-48z', '#a8643a'); part(c, 'M-19 -10v-8h34v8z', '#f4a261', { w: 2.4 }); line(c, 'M-15 -18v-22', 3, '#7f5539'); part(c, 'M-33 -38q18 -17 36 0q-6 -4 -9 0q-5 -4 -9 0q-5 -4 -9 0q-4 -4 -9 0z', '#ef476f'); },
  (c) => { part(c, 'M-25 -6q0 -10 8 -11l5 -9q2 -4 7 -4h10q5 0 8 6l3 7q8 1 8 11z', '#2b2d42'); part(c, 'M-11 -18l4 -7h8v7zM4 -18v-7h6l4 7z', '#bfe6e2', { w: 2 }); part(c, 'M-25 -10h49v4h-49z', '#ffd23f', { w: 2 }); },
  (c) => { part(c, 'M-6 -7v-22h22q4 0 4 5v17z', '#f4b41a'); part(c, 'M-1 -25h13v9h-13z', '#bfe6e2', { w: 2 }); part(c, 'M-26 -13h22v5h-22z', '#f4b41a', { w: 2.2 }); },
  (c) => { part(c, 'M-22 -6v-18h40v18z', '#fff3d6'); part(c, 'M-22 -15h40v5h-40z', '#ef6f9f', { w: 2 }); part(c, 'M-24 -24q3 -8 8 -8h28q5 0 8 8z', '#ef6f9f'); line(c, 'M18 -20l7 -7', 3, '#6f7787'); },
];
export function cart(c: C, skin: number, ang: number, tilt: number, col: string, o: { dead?: boolean; blast?: number; shield?: number; t?: number; roll?: number } = {}) {
  c.save(); c.scale(1.26, 1.26); c.rotate(-tilt); const dy = o.dead ? 5 : Math.sin((o.t ?? 0) * 11 + skin) * 0.4; if (o.dead) c.rotate(0.22); c.translate(0, dy);
  // the cannon stands behind the cart so that every vehicle keeps its own face
  c.save(); c.translate(0, -15); c.rotate(-(ang * Math.PI) / 180 + tilt); c.translate(-(o.blast ?? 0) * 8, 0); part(c, 'M-5 -5h23l2 -2h6v14h-6l-2 -2h-23z', o.dead ? '#5a5564' : '#8c96a5', { w: 2.8 }); part(c, 'M4 -5h4v10h-4z', col, { w: 2 }); c.restore();
  if (o.dead) c.filter = 'none'; CARTS[skin % CARTS.length](c); if (o.dead) { c.globalAlpha = 0.6; part(c, 'M-22 -8l8 -14l8 8l9 -12l12 18z', '#2b2333', { w: 0 }); c.globalAlpha = 1; }
  for (const x of skin === 2 ? [-13, 11] : skin === 6 ? [-20, 12] : [-14, 13]) { const r = skin === 2 && x > 0 ? 10 : skin === 6 && x < 0 ? 9 : 6.5; c.save(); c.translate(x, -r + 1); c.rotate(o.roll ?? 0); disc(c, 0, 0, r, skin === 6 && x < 0 ? '#c3ced8' : '#3b3148', 2.6); disc(c, 0, 0, r * 0.42, '#c3ced8', 1.4); line(c, `M${-r * 0.4} 0H${r * 0.4}`, 1.4); c.restore(); }
  disc(c, -4, -17, 3.6, '#fff', 1.8); disc(c, 4, -17, 3.6, '#fff', 1.8); if (o.dead) { line(c, 'M-6 -19l4 4M-2 -19l-4 4M2 -19l4 4M6 -19l-4 4', 1.5); } else { const q = (-ang * Math.PI) / 180; disc(c, -4 + Math.cos(q) * 1.4, -17 + Math.sin(q) * 1.4, 1.5, INK); disc(c, 4 + Math.cos(q) * 1.4, -17 + Math.sin(q) * 1.4, 1.5, INK); }
  c.restore();
  if (o.shield) { c.save(); c.globalAlpha = 0.25 + 0.4 * (o.shield / 45); c.beginPath(); c.arc(0, -16, 38, 0, 7); c.fillStyle = '#9be8ff'; c.fill(); c.globalAlpha = 0.9; c.lineWidth = 2.5; c.strokeStyle = '#e8fbff'; c.setLineDash([9, 5]); c.lineDashOffset = (o.t ?? 0) * 20; c.stroke(); c.restore(); }
}
/** a thing in flight (also the picture on its button) */
export function shell(c: C, w: WeaponK, t: number, small = false) {
  const d = wep(w), k = small ? 0.6 : 1; c.save(); c.scale(k, k);
  switch (d.kind) {
    case 'home': part(c, 'M12 -1l-7 -4q-8 -3 -14 3l-7 -2l3 5q7 7 16 4q5 -1 9 -6z', d.col); { const f = Math.sin(t * 22) * 8; part(c, `M-4 -2q2 ${-9 - f} 9 ${-11 - f}q0 8 -3 11z`, '#fff', { w: 2.2 }); } disc(c, 5, -2, 1.3, INK); part(c, 'M-4 5h7v6h-7z', '#c08552', { w: 1.8 }); break;
    case 'roll': disc(c, 0, 0, 9, d.col, 2.8); for (const [x, y] of [[-3, -3], [3, -1], [-1, 4], [4, 4]]) disc(c, x, y, 1.4, '#a85c10'); break;
    case 'bounce': disc(c, 0, 0, 8, d.col, 2.6); line(c, 'M-8 0Q0 5 8 0M-8 0Q0 -5 8 0', 1.6, '#fff'); break;
    case 'dig': part(c, 'M-9 -6h11l9 6l-9 6h-11z', d.col); line(c, 'M2 -6l3 12M6 -3l1 6', 1.6); part(c, 'M-13 -4h4v8h-4z', '#d7263d', { w: 2 }); break;
    case 'dirt': part(c, 'M-9 5q-3 -12 6 -13q10 -2 12 6q2 9 -6 9h-8z', d.col); disc(c, -2, -2, 1.5, '#7f4a25'); disc(c, 4, 1, 1.5, '#7f4a25'); break;
    case 'fountain': part(c, 'M-7 7l4 -14h6l4 14z', '#ef476f'); disc(c, 0, -9, 3, '#fff3b0', 1.6); break;
    case 'bolt': part(c, 'M2 -12l-9 13h6l-2 11l10 -14h-6z', d.col); break;
    case 'flow': part(c, 'M0 -12q9 11 9 16q0 8 -9 8q-9 0 -9 -8q0 -5 9 -16z', d.col); disc(c, -3, 4, 2, '#d8f5a2'); break;
    case 'raid': part(c, 'M-7 -3h14v11h-14z', '#c08552'); line(c, 'M0 -3v11M-7 2h14', 1.8, '#fff3d6'); line(c, 'M-7 -3L-10 -11M7 -3L10 -11', 1.4); part(c, 'M-12 -10q12 -12 24 0q-6 -3 -8 0q-4 -3 -8 0q-3 -3 -8 0z', d.col, { w: 2 }); break;
    case 'spiral': { c.beginPath(); for (let a = 0; a < 15; a += 0.4) { const r = 1 + a * 0.62; c.lineTo(Math.cos(a + t * 6) * r, Math.sin(a + t * 6) * r); } c.lineWidth = 5.6; c.lineCap = 'round'; c.strokeStyle = INK; c.stroke(); c.lineWidth = 3; c.strokeStyle = d.col; c.stroke(); break; }
    case 'split': disc(c, 0, 0, 9, d.col, 2.8); line(c, 'M-6 -4q3 2 1 7M1 -8q-1 6 3 9M6 -5q-2 3 0 7', 1.5, '#4a2f1c'); break;
    case 'jump': part(c, 'M0 -11l3 8l8 3l-8 3l-3 8l-3 -8l-8 -3l8 -3z', d.col); break;
    case 'self': if (w === 'dhaal') part(c, 'M0 -11q6 3 10 3q0 14 -10 19q-10 -5 -10 -19q4 0 10 -3z', d.col); else { part(c, 'M-7 -5h14l-2 14h-10z', '#dff3f5', { w: 2.4 }); part(c, 'M-6 -1h12l-1.500 9h-9z', d.col, { w: 0 }); line(c, 'M-3 -8q2 -3 0 -5M3 -8q2 -3 0 -5', 1.6, '#cfd8e3'); } break;
    case 'fan': for (const [x, y] of [[-5, 3], [5, 3], [0, -5]]) disc(c, x, y, 5, d.col, 2.2); break;
    default: disc(c, 0, 0, w === 'badagola' ? 10 : 7.5, d.col, 2.8); if (w === 'phawda') part(c, 'M-4 -4h8v6q-4 5 -8 0z', '#e9ecef', { w: 1.8 }); else disc(c, -2.5, -2.5, 2, '#ffffff88');
  }
  c.restore();
}

interface Bit { x: number; y: number; vx: number; vy: number; t: number; life: number; r: number; col: string; k: 'puff' | 'earth' | 'ring' | 'word'; s?: string; n?: number }
const CRY = ['Arre!', 'Oye!', 'Hai!', 'Uff!', 'Baap re!', 'Bas!'], BIG = ['DHOOM!', 'PHATAAK!', 'DHADAAM!', 'BOOM!'];

export class Stage {
  private back: HTMLCanvasElement | null = null; private backKey = ''; private earth: HTMLCanvasElement | null = null; private earthOf: number[] | null = null; private earthK = 1;
  bits: Bit[] = []; t = 0; shake = 0; cam = { x: W / 2, y: H / 2, z: 1 }; k = 1; private seen = 0; f: Flight | null = null; ft = 0; private fired = { hits: 0, bangs: 0, moves: 0 }; private angs: number[] = []; private xs: number[] = []; private roll: number[] = []; private flash = 0; private fallen: number[] = []; private recoil: { i: number; t: number } = { i: -1, t: 0 };
  private tall = H;
  /** the picture behind the land; `tall` is as high as the window needs */
  private sky(land: LandK, k: number, tall: number) {
    const key = `${land} ${k.toFixed(2)} ${tall}`; if (key === this.backKey) return; this.backKey = key; this.tall = tall; const e = newCanvas(W * k, tall * k), c = e.getContext('2d'); if (!c) return; c.scale(k, k);
    for (const l of themeOf(land).layers) { c.save(); l.draw(c, W, tall); c.restore(); } c.fillStyle = 'rgba(255,255,255,.07)'; c.fillRect(0, 0, W, tall); this.back = e;
  }
  private soil(g: number[], land: LandK, k: number) {
    if (this.earthOf === g && this.earth && this.earthK === k) return; this.earthOf = g; this.earthK = k; if (!this.earth || this.earth.width !== Math.ceil(W * k)) this.earth = newCanvas(W * k, H * k); const c = this.earth.getContext('2d'); if (!c) return;
    const [m, d, e] = EARTH[land], p = () => { c.beginPath(); c.moveTo(-40, H + 40); c.lineTo(-40, H - g[0]); for (let i = 0; i < N; i++) c.lineTo(i * CELL, H - g[i]); c.lineTo(W + 40, H - g[N - 1]); c.lineTo(W + 40, H + 40); c.closePath(); };
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.earth.width, this.earth.height); c.setTransform(k, 0, 0, k, 0, 0); const gr = c.createLinearGradient(0, H * 0.35, 0, H); gr.addColorStop(0, m); gr.addColorStop(1, d); p(); c.fillStyle = gr; c.fill(); c.save(); p(); c.clip();
    c.strokeStyle = shade(d, -0.1); c.globalAlpha = 0.35; c.lineWidth = 5; for (let y = H - 40; y > 200; y -= 58) { c.beginPath(); for (let x = -10; x <= W + 10; x += 30) c.lineTo(x, y + Math.sin(x * 0.013 + y) * 12 + Math.sin(x * 0.041 + y * 3) * 5); c.stroke(); }
    c.globalAlpha = 0.5; for (let i = 0; i < 170; i++) { const v = Math.sin(i * 91.7) * 43758.5, x = (v - Math.floor(v)) * W, q = Math.sin(i * 37.3 + 4) * 24634.6, y = H - (q - Math.floor(q)) * 380, r = 3 + (i % 5) * 1.6; c.beginPath(); c.ellipse(x, y, r * 1.4, r, i, 0, 7); c.fillStyle = i % 3 ? shade(m, 0.13) : shade(d, -0.06); c.fill(); } c.globalAlpha = 1;
    c.lineJoin = 'round'; p(); c.lineWidth = 26; c.strokeStyle = shade(e, -0.14); c.stroke(); p(); c.lineWidth = 17; c.strokeStyle = e; c.stroke(); c.restore(); p(); c.lineWidth = 3.4; c.strokeStyle = INK; c.stroke();
  }
  puff(x: number, y: number, n: number, col: string[], v: number, r: number) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, q = v * (0.3 + Math.random() * 0.7); this.bits.push({ x, y, vx: Math.cos(a) * q, vy: Math.sin(a) * q + v * 0.25, t: 0, life: 0.5 + Math.random() * 0.6, r: r * (0.5 + Math.random() * 0.7), col: col[i % col.length], k: 'puff' }); } }
  private bang(b: Flight['bangs'][0], land: LandK) {
    const [m, d, e] = EARTH[land];
    if (b.kind === 'boom' || b.kind === 'dirt') {
      this.shake = Math.min(1, this.shake + b.r / 70); const n = Math.round(b.r / 3);
      for (let i = 0; i < n; i++) { const a = Math.random() * 3.14, v = 120 + Math.random() * 260; this.bits.push({ x: b.x, y: b.y, vx: Math.cos(a) * v * 0.8, vy: Math.sin(a) * v, t: 0, life: 0.8 + Math.random() * 0.7, r: 2 + Math.random() * 4.5, col: [m, d, e][i % 3], k: 'earth' }); }
      if (b.kind === 'boom') { this.flash = Math.min(0.5, b.r / 130); this.bits.push({ x: b.x, y: b.y, vx: 0, vy: 0, t: 0, life: 0.42, r: b.r, col: '#fff3b0', k: 'ring' }); this.puff(b.x, b.y, Math.round(b.r / 4), ['#fff3d6', '#ffd166', '#f4a261', '#8d8299'], b.r * 2.2, b.r * 0.32); if (b.r >= 48) this.bits.push({ x: b.x, y: b.y + b.r + 18, vx: 0, vy: 26, t: 0, life: 1.1, r: 34, col: '#ffd23f', k: 'word', s: BIG[Math.floor(Math.random() * BIG.length)] }); hush(0.25 + b.r / 90, 240 + 7000 / b.r, { vol: Math.min(0.8, 0.25 + b.r / 110), slide: 0.2 }); blip(130 - b.r * 0.7, 0.35, { type: 'sine', vol: 0.35, slide: 0.4 }); } else { this.puff(b.x, b.y, 14, [m, e], 120, 16); hush(0.4, 260, { vol: 0.5 }); }
    } else if (b.kind === 'bolt') { this.flash = 0.8; this.shake = 0.8; hush(0.7, 3500, { vol: 0.6, slide: 0.06 }); }
    else if (b.kind === 'juice') { this.puff(b.x, b.y, 3, ['#a7e34b', '#7cb518'], 50, 5); blip(500 + Math.random() * 300, 0.05, { type: 'sine', vol: 0.06, slide: 1.6 }); }
    else if (b.kind === 'puff') { this.puff(b.x, b.y, 16, ['#e0aaff', '#fff', '#c77dff'], 130, 12); run([523, 784, 1175], 0.05, { type: 'sine', vol: 0.09 }); }
    else { this.puff(b.x, b.y + 14, 12, b.kind === 'chai' ? ['#fff3d6', '#c08552'] : ['#caf0f8', '#48cae4'], 90, 8); run(b.kind === 'chai' ? [392, 494, 587, 784] : [330, 440, 660], 0.07, { type: 'triangle', vol: 0.12 }); }
  }
  /** picks up a new shot and moves time on */
  tick(s: S, dt: number) {
    this.t += dt; this.shake = Math.max(0, this.shake - dt * 2); this.flash = Math.max(0, this.flash - dt * 2.4); this.recoil.t = Math.max(0, this.recoil.t - dt * 3);
    if (s.phase === 'fly' && s.shot && s.shot.n !== this.seen) { this.seen = s.shot.n; this.f = replay(s); this.ft = 0; this.fired = { hits: 0, bangs: 0, moves: 0 }; const d = wep(s.shot.w); this.recoil = { i: s.shot.seat, t: d.kind === 'self' ? 0 : 1 }; if (d.kind !== 'self') { hush(0.22, 500, { vol: 0.55, slide: 0.3 }); blip(150, 0.2, { type: 'sine', vol: 0.4, slide: 0.4 }); const [x, y] = muzzle(s.shot.ground, s.shot.guns[s.shot.seat], s.shot.a); this.puff(x, y, 9, ['#fff', '#e9e3ee'], 90, 9); const long = this.f.tracks[0] ? this.f.tracks[0].pts.length / 60 : 1; blip(d.kind === 'home' ? 900 : 1100, Math.min(3, long), { type: 'sine', vol: 0.025, slide: 0.35, at: 0.1 }); } }
    if (s.phase !== 'fly' && this.f) { this.f = null; if (s.phase === 'over' || s.phase === 'between') run([523, 659, 784, 1047, 1319], 0.11, { type: 'triangle', vol: 0.16 }); }
    const f = this.f; if (f) {
      this.ft += dt;
      const by = f.bangs, order = by.slice().sort((a, b) => a.t - b.t); while (this.fired.bangs < order.length && order[this.fired.bangs].t <= this.ft) this.bang(order[this.fired.bangs++], s.land);
      const hs = f.hits.slice().sort((a, b) => a.t - b.t); while (this.fired.hits < hs.length && hs[this.fired.hits].t <= this.ft) { const h = hs[this.fired.hits++], was = this.bits.find((b) => b.k === 'word' && b.n === h.seat + 1 && b.t < 0.7); if (was && h.dmg) { was.s = `-${-Number(was.s) + h.dmg}`; was.t = Math.min(was.t, 0.2); blip(200, 0.08, { type: 'sawtooth', vol: 0.06, slide: 0.5 }); continue; } this.bits.push({ n: h.dmg ? h.seat + 1 : 0, x: h.x, y: h.y + 40, vx: 0, vy: 46, t: 0, life: 1.3, r: 24, col: h.dmg ? '#ff5d5d' : '#9be8ff', k: 'word', s: h.dmg ? `-${h.dmg}` : 'Dhaal!' }); if (h.dmg > 12 && Math.random() < 0.7) this.bits.push({ x: h.x + 26, y: h.y + 26, vx: 12, vy: 22, t: -0.25, life: 1.2, r: 17, col: '#fff', k: 'word', s: CRY[Math.floor(Math.random() * CRY.length)] }); blip(200, 0.12, { type: 'sawtooth', vol: 0.09, slide: 0.5 }); }
    }
    for (const b of this.bits) { b.t += dt; if (b.t < 0) continue; b.x += b.vx * dt; b.y += b.vy * dt; if (b.k === 'earth') b.vy -= 520 * dt; else if (b.k === 'puff') { b.vx *= 1 - 3 * dt; b.vy *= 1 - 3 * dt; } } this.bits = this.bits.filter((b) => b.t < b.life && b.y > -30);
  }
  /** the ground at this moment of the flight, with loose earth still on its way down */
  private ground(s: S): number[] {
    const f = this.f; if (!f || !s.shot) return s.ground; let g = s.shot.ground, last: { t: number; g: number[] } | null = null;
    for (const q of f.grounds) if (q.t <= this.ft) { if (last) g = last.g; last = q; } if (!last) return g; const m = Math.min(1, (this.ft - last.t) / 0.28); if (m >= 1) return last.g; const e = m * m, a = g, b = last.g; return a.map((v, i) => v + (b[i] - v) * e);
  }
  view(cw: number, ch: number, css: number, focus: [number, number] | null, dt: number) {
    // a wide window may hide a little sky, but both ends of the land stay in sight
    const fit = Math.max(Math.min(cw / W, ch / H), 0.0001), near = css < 760 && focus ? 1.75 : 1, z = Math.max(fit, Math.min(cw / W, fit * 1.12)) * near, k = 1 - Math.exp(-dt * 4);
    this.cam.z += (z - this.cam.z) * (this.cam.z === 1 ? 1 : k); const hw = cw / 2 / this.cam.z, hh = ch / 2 / this.cam.z, tx = focus && near > 1 ? focus[0] : W / 2, ty = focus && near > 1 ? focus[1] : hh; this.cam.x += (tx - this.cam.x) * k; this.cam.y += (ty - this.cam.y) * k; this.cam.x = hw * 2 >= W ? W / 2 : Math.max(hw, Math.min(W - hw, this.cam.x)); this.cam.y = Math.max(hh, Math.min(Math.max(hh, H + 260 - hh), this.cam.y));
  }
  toWorld(x: number, y: number, cw: number, ch: number): [number, number] { return [(x - cw / 2) / this.cam.z + this.cam.x, this.cam.y - (y - ch / 2) / this.cam.z]; }
  draw(c: C, cw: number, ch: number, css: number, s: S, dt: number, o: { names: string[]; aim: { a: number; p: number; w: WeaponK } | null; help: number; me: number }) {
    this.tick(s, dt); const f = this.f, guns0 = f && s.shot ? s.shot.guns : s.guns;
    const head = f ? f.tracks.filter((q) => this.ft >= q.t0 && this.ft < q.t0 + (q.pts.length / 2) / 30)[0] : null; let focus: [number, number] | null = null;
    const g = this.ground(s), at = (i: number) => { let x = guns0[i].x; if (f) for (const m of f.moves) if (m.seat === i && m.t <= this.ft) x = m.x; return x; };
    if (head) { const i = Math.min(head.pts.length / 2 - 1, Math.floor((this.ft - head.t0) * 30)); focus = [head.pts[i * 2], head.pts[i * 2 + 1]]; } else if (f && f.bangs.length && this.ft > 0.4) { const b = f.bangs[f.bangs.length - 1]; focus = [b.x, b.y + 40]; } else if (s.phase === 'aim') { const u = s.guns[s.turn]; focus = [u.x, top(s.ground, u.x) + 90]; }
    this.view(cw, ch, css, focus, dt); const k = this.cam.z, sx = Math.sin(this.t * 61) * this.shake * 7, sy = Math.cos(this.t * 53) * this.shake * 7, X = cw / 2 - this.cam.x * k + sx * k, Y = ch / 2 + this.cam.y * k + sy * k; this.k = k;
    const q = Math.min(1.6, Math.max(0.6, Math.ceil(k * 4) / 4)); this.sky(s.land, Math.min(1, q), Math.max(H, Math.ceil((ch * W) / Math.max(cw, W * k) / 40) * 40)); this.soil(g, s.land, q);
    c.setTransform(1, 0, 0, 1, 0, 0); const T = themeOf(s.land) as any; c.fillStyle = (T.sky && T.sky[0]) || '#2b2333'; c.fillRect(0, 0, cw, ch);
    if (this.back) { const bw = Math.max(cw, W * k), bh = (bw / W) * this.tall, by = Math.max(-(bh - ch) * 0.3, Y - bh); if (by > 0) { c.drawImage(this.back, 0, 0, this.back.width, 6, (cw - bw) / 2, 0, bw, by + 1); } c.drawImage(this.back, (cw - bw) / 2, by, bw, bh); }
    // world: y goes up, so everything is drawn at -y
    c.setTransform(k, 0, 0, k, X, Y);
    c.fillStyle = EARTH[s.land][1]; c.fillRect(-600, -2, W + 1200, 700);
    // the land goes on to both sides, as high as it is at its ends
    const [m, d, e] = EARTH[s.land], deep = c.createLinearGradient(0, -H * 0.65, 0, 0); deep.addColorStop(0, m); deep.addColorStop(1, d);
    for (const [x, y] of [[-600, g[0]], [W - 1, g[N - 1]]]) { for (const [fill, top, high] of [[deep, 0, y], [shade(e, -0.14), 0, 13], [e, 0, 8.5], [INK, -1.7, 3.4]] as [string | CanvasGradient, number, number][]) { c.fillStyle = fill; c.fillRect(x, top - y, 601, high); } }
    if (this.earth) c.drawImage(this.earth, 0, -H, W, H);
    if (s.walls === 'bounce') for (const x of [0, W]) { c.fillStyle = '#ffffff44'; c.fillRect(x - 3, -H * 2, 6, H * 2); }
    // hp as it is right now
    const hp = guns0.map((u) => u.hp), sh = guns0.map((u) => u.shield); if (f) { for (const h of f.hits) if (h.t <= this.ft) hp[h.seat] -= h.dmg; if (this.ft > 0.1 && s.shot!.w === 'chai') hp[s.shot!.seat] = f.guns[s.shot!.seat].hp; f.guns.forEach((u, i) => { if (u.shield !== guns0[i].shield && f.hits.some((h) => h.seat === i && h.t <= this.ft)) sh[i] = u.shield; }); if (s.shot!.w === 'dhaal' && this.ft > 0.1) sh[s.shot!.seat] = 45; }
    guns0.forEach((u, i) => {
      const want = f && s.shot!.seat === i ? s.shot!.a : i === s.turn && o.aim && s.phase === 'aim' ? o.aim.a : u.ang; this.angs[i] = (this.angs[i] ?? want) + (want - (this.angs[i] ?? want)) * Math.min(1, dt * (o.aim && i === s.turn ? 30 : 14)); const x0 = at(i), x = this.xs[i] === undefined || Math.abs(this.xs[i] - x0) > 60 ? x0 : this.xs[i] + (x0 - this.xs[i]) * Math.min(1, dt * 14); this.roll[i] = (this.roll[i] ?? 0) + (x - (this.xs[i] ?? x)) / 7; this.xs[i] = x;
      const y = top(g, x), dead = hp[i] <= 0; this.fallen[i] = this.fallen[i] === undefined || y > this.fallen[i] ? y : Math.max(y, this.fallen[i] - dt * 260); c.save(); c.translate(x, -this.fallen[i]); const col = s.teams ? TEAMS[u.team] : COL[i];
      if (dead && Math.random() < dt * 5) this.bits.push({ x, y: y + 16, vx: 0, vy: 34, t: 0, life: 1.2, r: 7, col: '#6b6275', k: 'puff' });
      cart(c, u.skin, this.angs[i], slope(g, x), col, { dead, blast: this.recoil.i === i ? this.recoil.t : 0, shield: dead ? 0 : sh[i], t: this.t, roll: this.roll[i] });
      if (!dead) { const m = Math.max(1, Math.min(1.7, 0.95 / k)); c.scale(m, m); c.font = `800 13px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 4; c.strokeStyle = INK; c.strokeText(o.names[i] ?? '', 0, -68); c.fillStyle = '#fff'; c.fillText(o.names[i] ?? '', 0, -68); c.fillStyle = INK; c.fillRect(-23, -60, 46, 8); c.fillStyle = hp[i] > 50 ? '#7ee787' : hp[i] > 25 ? '#ffd23f' : '#ff5d5d'; c.fillRect(-21, -58, 42 * Math.max(0, hp[i] / 100), 4); if (i === s.turn && s.phase === 'aim') part(c, `M-7 ${-88 + Math.sin(this.t * 6) * 3}h14l-7 9z`, col, { w: 2.2 }); }
      c.restore();
    });
    // the line of aim
    if (o.aim && s.phase === 'aim' && o.help) { const u = s.guns[s.turn], [mx, my] = muzzle(s.ground, u, o.aim.a), v = o.aim.p * SPEED; let x = mx, y = my, vx = Math.cos((o.aim.a * Math.PI) / 180) * v, vy = Math.sin((o.aim.a * Math.PI) / 180) * v; if (wep(o.aim.w).kind !== 'self') for (let i = 0; i < (o.help > 1 ? 500 : 44); i++) { vx += s.wind / 60; vy -= GRAV / 60; x += vx / 60; y += vy / 60; if (i % 5 === 4) { c.globalAlpha = o.help > 1 ? 0.8 : 1 - i / 48; disc(c, x, -y, 2.9, '#fff', 1.4); } if (y < top(s.ground, x) || x < 0 || x > W) break; } c.globalAlpha = 1; }
    // shots in the air
    if (f) for (const tr of f.tracks) { const u = (this.ft - tr.t0) * 30, n = tr.pts.length / 2; if (u < 0 || u >= n) continue; const i = Math.min(n - 1, Math.floor(u)), j = Math.min(n - 1, i + 1), z = u - i, x = tr.pts[i * 2] + (Math.abs(tr.pts[j * 2] - tr.pts[i * 2]) > 200 ? 0 : (tr.pts[j * 2] - tr.pts[i * 2]) * z), y = tr.pts[i * 2 + 1] + (tr.pts[j * 2 + 1] - tr.pts[i * 2 + 1]) * z, a = Math.atan2(-(tr.pts[j * 2 + 1] - tr.pts[i * 2 + 1]), tr.pts[j * 2] - tr.pts[i * 2]);
      if (Math.random() < dt * 40 && wep(tr.w).kind !== 'flow') this.bits.push({ x, y, vx: 0, vy: 0, t: 0, life: 0.5, r: tr.small ? 4 : 7, col: tr.w === 'anaar' ? '#ffd166' : '#ffffffcc', k: 'puff' }); c.save(); c.translate(x, -y); const d = wep(tr.w).kind; if (d === 'home') { if (Math.cos(a) < 0) c.scale(-1, 1); } else if (d === 'roll') c.rotate(x / 9); else if (['dig', 'shell', 'bolt', 'flow'].includes(d)) c.rotate(a); else c.rotate(this.t * 5); if (d === 'fountain' && tr.small) disc(c, 0, 0, 4, '#ffd166', 1.8); else shell(c, tr.w, this.t, tr.small); c.restore(); if (y > this.cam.y + ch / 2 / k - 10) { c.save(); c.translate(x, -(this.cam.y + ch / 2 / k - 26)); part(c, 'M-8 8h16l-8 -13z', '#fff', { w: 2.2 }); c.restore(); } }
    if (f) for (const b of f.bangs) if (b.kind === 'bolt' && this.ft >= b.t && this.ft < b.t + 0.3) { c.lineJoin = 'round'; for (const [w, col] of [[13, '#48cae4'], [6, '#fff']] as [number, string][]) { c.beginPath(); c.moveTo(b.x, -H * 1.6); for (let y = H * 1.6, n = 0; y > b.y; y -= 42, n++) c.lineTo(b.x + Math.sin(n * 7.3 + Math.floor(this.ft * 30)) * 20, -y); c.lineTo(b.x, -b.y); c.lineWidth = w; c.strokeStyle = col; c.globalAlpha = 1 - (this.ft - b.t) / 0.3; c.stroke(); } c.globalAlpha = 1; } else if (b.kind === 'bolt' && this.ft > b.t - 0.55 && this.ft < b.t) { c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.arc(b.x, -b.y, 16 + Math.sin(this.t * 30) * 4, 0, 7); c.stroke(); }
    for (const b of this.bits) { if (b.t < 0) continue; const u = b.t / b.life; c.save(); c.translate(b.x, -b.y);
      if (b.k === 'puff') { c.globalAlpha = 1 - u * u; disc(c, 0, 0, b.r * (0.6 + u * 0.7), b.col, 1.6, mix(b.col.slice(0, 7), INK, 0.4)); } else if (b.k === 'earth') disc(c, 0, 0, b.r, b.col, 1.6); else if (b.k === 'ring') { const r = b.r * (0.5 + u * 0.75); c.globalAlpha = 1 - u; c.beginPath(); for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283, q2 = r * (i % 2 ? 1.12 : 0.8); c.lineTo(Math.cos(a) * q2, Math.sin(a) * q2); } c.closePath(); c.fillStyle = u < 0.35 ? '#fff' : '#ffd166'; c.fill(); c.lineWidth = 4; c.strokeStyle = '#e4572e'; c.stroke(); }
      else if (b.k === 'word') { const m = Math.max(1, Math.min(1.8, 0.9 / k)) * (u < 0.12 ? u / 0.12 : 1); c.scale(m, m); c.globalAlpha = u > 0.75 ? (1 - u) / 0.25 : 1; if (b.r > 30) shout(c, b.s!, b.r, b.col); else { c.font = `800 ${b.r}px ${FONT}`; c.textAlign = 'center'; c.lineWidth = b.r * 0.28; c.lineJoin = 'round'; c.strokeStyle = INK; c.strokeText(b.s!, 0, 0); c.fillStyle = b.col; c.fillText(b.s!, 0, 0); } }
      c.restore(); }
    c.setTransform(1, 0, 0, 1, 0, 0); if (this.flash > 0) { c.fillStyle = `rgba(255,255,255,${this.flash * 0.6})`; c.fillRect(0, 0, cw, ch); }
    // wind and round
    const u = Math.max(0.8, Math.min(1.5, css / 900)) * (cw / css); c.save(); c.translate(cw / 2, 30 * u); c.scale(u, u); part(c, 'M-62 -18h124q8 0 8 8v18q0 8 -8 8h-124q-8 0 -8 -8v-18q0 -8 8 -8z', CREAM, { w: 3 }); const wd = f && s.shot ? s.shot.wind : s.wind; c.font = `800 14px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK; c.fillText(wd ? `Wind ${Math.abs(wd)}` : 'No wind', 0, -7); const n = Math.min(5, Math.ceil(Math.abs(wd) / 12)); for (let i = 0; i < n; i++) part(c, `M${-6 * Math.sign(wd)} 3l${11 * Math.sign(wd)} 4l${-11 * Math.sign(wd)} 4z`.replace('M', 'M'), i < 2 ? '#2a9d8f' : i < 4 ? '#f4a127' : '#d7263d', { w: 1.4 }), c.translate(13 * Math.sign(wd), 0); c.restore();
    if (s.phase === 'between' || s.phase === 'over') { c.save(); c.translate(cw / 2, ch * 0.36); c.scale(u, u); const w = s.lastWin; shout(c, w < 0 ? 'Nobody left!' : s.teams ? `${w ? 'Red' : 'Blue'} team wins` : `${o.names[w]} wins`, Math.min(54, (cw / u) * 0.1), '#ffd23f'); c.font = `800 18px ${FONT}`; c.fillStyle = '#fff'; c.textAlign = 'center'; c.lineWidth = 5; c.strokeStyle = INK; const m = s.phase === 'over' ? 'The match is over' : `Round ${s.round} of ${s.rounds}`; c.strokeText(m, 0, 44); c.fillText(m, 0, 44); c.restore(); }
  }
}

function Pic({ w, n = 34 }: { w: WeaponK; n?: number }) { const ref = useRef<HTMLCanvasElement>(null); useEffect(() => { const c = ref.current?.getContext('2d'); if (!c) return; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 80, 80); c.translate(40, 40); c.scale(2.3, 2.3); shell(c, w, 0); }, [w]); return <canvas ref={ref} width={80} height={80} style={{ width: n + 'px', height: n + 'px' }} />; }

export default function View({ view: s, interactive, seat, names, hint, onAction, local }: CustomViewProps<S>) {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), st = useMemo(() => new Stage(), []), mine = interactive && s.phase === 'aim' && s.turn === seat;
  const u: Gun | undefined = s.guns[seat], [aim, setAim] = useState({ a: u?.ang ?? 60, p: u?.pow ?? 60, w: (u?.w ?? 'gola') as WeaponK }), [open, setOpen] = useState(false), [help, setHelp] = useState<number>(() => disk.get('topchi:aim', 1));
  const now = useRef(aim); now.current = aim; const drag = useRef(false), S0 = useRef(s); S0.current = s; void local;
  useEffect(() => { if (mine && u) { setAim({ a: u.ang, p: u.pow, w: has(u, u.w) ? u.w : 'gola' }); setOpen(false); } }, [mine, s.n, seat]);
  useEffect(() => { if (hint && hint.k === 'fire') setAim({ a: hint.a, p: hint.p, w: hint.w }); }, [hint]);
  const set = (q: Partial<typeof aim>) => setAim((o) => { const n = { ...o, ...q }; n.a = Math.max(0, Math.min(180, Math.round(n.a))); n.p = Math.max(5, Math.min(100, Math.round(n.p))); return n; });
  const fire = () => { if (mine) { const q = now.current; setOpen(false); onAction({ k: 'fire', w: q.w, a: q.a, p: q.p }); } }, drive = (d: number) => { if (mine && canGo(s, seat, d)) { hush(0.12, 300, { vol: 0.2 }); onAction({ k: 'go', d }); } };
  const own = u ? WK.filter((k) => has(u, k)) : [], next = (d: number) => { const i = own.indexOf(now.current.w); set({ w: own[(i + d + own.length) % own.length] }); };
  const act = useRef({ fire, drive, next, set }); act.current = { fire, drive, next, set };
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.target as HTMLElement)?.closest?.('input,textarea')) return; const q = now.current, A = act.current, n = e.shiftKey ? 5 : 1; let hit = true; switch (e.key) { case 'ArrowLeft': A.set({ a: q.a + n }); break; case 'ArrowRight': A.set({ a: q.a - n }); break; case 'ArrowUp': A.set({ p: q.p + n }); break; case 'ArrowDown': A.set({ p: q.p - n }); break; case ' ': case 'Enter': if (!e.repeat) A.fire(); break; case 'a': case 'A': A.drive(-1); break; case 'd': case 'D': A.drive(1); break; case 'Tab': case 'e': A.next(1); break; case 'q': A.next(-1); break; default: hit = false; } if (hit) e.preventDefault(); }; if (mine) addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [mine]);
  useEffect(() => { const el = box.current!, c = cv.current!; const fit = () => { const q = Math.min(2, devicePixelRatio || 1); c.width = Math.max(1, Math.round(el.clientWidth * q)); c.height = Math.max(1, Math.round(el.clientHeight * q)); }; const r = new ResizeObserver(fit); r.observe(el); fit(); return () => r.disconnect(); }, []);
  useLoop((dt) => { const c = cv.current, g = c?.getContext('2d'); if (c && g) st.draw(g, c.width, c.height, c.clientWidth || c.width, S0.current, dt, { names, aim: mine ? now.current : null, help, me: seat }); });
  if (typeof localStorage !== 'undefined' && localStorage.getItem('openplay:e2e')) (window as any).__tp = { s, st };
  const point = (e: PointerEvent) => { const c = cv.current!, r = c.getBoundingClientRect(), [x, y] = st.toWorld(((e.clientX - r.left) / r.width) * c.width, ((e.clientY - r.top) / r.height) * c.height, c.width, c.height), gx = s.guns[seat].x, gy = top(s.ground, gx) + 19; let a = (Math.atan2(y - gy, x - gx) * 180) / Math.PI; if (a < 0) a = a < -90 ? 180 : 0; set({ a, p: Math.hypot(x - gx, y - gy) / 3 }); };
  const step = (k: 'a' | 'p', d: number) => { let id: any = 0, n = 0; const go2 = () => { act.current.set({ [k]: now.current[k] + d * (n++ > 14 ? 3 : 1) }); }; return { onPointerDown: (e: PointerEvent) => { e.preventDefault(); go2(); id = setTimeout(() => { id = setInterval(go2, 55); (e.currentTarget as any) && ((window as any).__tpid = id); }, 300); const off = () => { clearTimeout(id); clearInterval(id); removeEventListener('pointerup', off); removeEventListener('pointercancel', off); }; addEventListener('pointerup', off); addEventListener('pointercancel', off); }, onContextMenu: (e: Event) => e.preventDefault() }; };
  return <div class="tp">
    <div class="tp-box" ref={box}><canvas ref={cv} style={{ touchAction: 'none', cursor: mine ? 'crosshair' : 'default' }} onPointerDown={(e: any) => { if (!mine) return; if (open) { setOpen(false); return; } drag.current = true; e.currentTarget.setPointerCapture?.(e.pointerId); point(e); }} onPointerMove={(e: any) => drag.current && mine && point(e)} onPointerUp={() => { drag.current = false; }} />
      {open && mine && <div class="tp-bag">{own.map((k) => <button key={k} class={k === aim.w ? 'on' : ''} onClick={() => { set({ w: k }); setOpen(false); }}><Pic w={k} /><b>{WEAPONS[k].name}{k !== 'gola' && u!.bag[k]! > 1 ? ` ×${u!.bag[k]}` : ''}</b><small>{WEAPONS[k].text}</small></button>)}</div>}
      <button class="tp-help" onClick={() => { const n = (help + 1) % 3; setHelp(n); disk.set('topchi:aim', n); }}>Aim line: {['off', 'short', 'full'][help]}</button></div>
    <div class={'tp-bar' + (mine ? '' : ' off')}>
      <button class="tp-w" disabled={!mine} onClick={() => setOpen(!open)}><Pic w={aim.w} /><span><b>{WEAPONS[aim.w].name}</b><small>{mine ? 'Change' : names[s.turn]}</small></span></button>
      <div class="tp-n"><small>Angle</small><button disabled={!mine} aria-label="angle left" {...step('a', 1)}>◀</button><b>{aim.a > 90 ? 180 - aim.a : aim.a}°</b><button disabled={!mine} aria-label="angle right" {...step('a', -1)}>▶</button></div>
      <div class="tp-n"><small>Power</small><button disabled={!mine} aria-label="less power" {...step('p', -1)}>−</button><b>{aim.p}</b><button disabled={!mine} aria-label="more power" {...step('p', 1)}>+</button></div>
      <div class="tp-n"><small>Fuel {u?.fuel ?? 0}</small><button disabled={!mine || !canGo(s, seat, -1)} aria-label="drive left" onClick={() => drive(-1)}>⇤</button><button disabled={!mine || !canGo(s, seat, 1)} aria-label="drive right" onClick={() => drive(1)}>⇥</button></div>
      <button class="tp-fire" disabled={!mine} onClick={fire}>FIRE!</button>
    </div>
  </div>;
}
void SHOUT;
