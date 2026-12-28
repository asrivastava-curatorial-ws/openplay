/** Gem Ruins drawing: a per-world tile atlas painted in code (pseudo-3D walls with front faces,
 *  jungle leaves, castle rubble, snow), animated water, ice and fire, the explorer and the creatures,
 *  particles, and torch-light for the dark worlds. */
import { fireOn, gatesOpen, trapUp, type St, type WorldId } from './engine';

export const TS = 64;
interface Pal {
  bg: string; floor: string[]; line: string; top: string; top2: string; face: string; dark: string; mortar: string; accent: string;
  earth: string[]; earthHi: string; water: string; waterHi: string; rock: [string, string]; ambient: number; lightCol: string;
}
const PAL: Record<WorldId, Pal> = {
  angkor: { bg: '#15120c', floor: ['#4b4335', '#453d30', '#41392c', '#4f4738'], line: '#2d281f', top: '#cfae72', top2: '#bd9a5e', face: '#8f6f40', dark: '#5f4a2b', mortar: '#6d5636', accent: '#6f9a2e', earth: ['#2f7d33', '#3a8f3e', '#25692a'], earthHi: '#7cc576', water: '#1c6a66', waterHi: '#58bcae', rock: ['#b2ada2', '#6e6a61'], ambient: 0.1, lightCol: '255,214,150' },
  bavaria: { bg: '#0a0b0e', floor: ['#363a40', '#31353b', '#3a3e44', '#33373d'], line: '#202226', top: '#80868f', top2: '#727881', face: '#50555c', dark: '#33373c', mortar: '#2a2d31', accent: '#8a2b2b', earth: ['#6d4c41', '#5d4037', '#7a5547'], earthHi: '#a98b7f', water: '#143a5c', waterHi: '#4688c0', rock: ['#a6a6a6', '#5d5d5d'], ambient: 0.62, lightCol: '255,176,96' },
  siberia: { bg: '#0b1522', floor: ['#a6c0d6', '#9fbad1', '#adc6db', '#9ab5cc'], line: '#86a2ba', top: '#7898b9', top2: '#86a6c6', face: '#4d6a8a', dark: '#36506b', mortar: '#3e5876', accent: '#e8f6ff', earth: ['#f3f8fd', '#e6eff8', '#fbfdff'], earthHi: '#ffffff', water: '#1d5c88', waterHi: '#86cdf3', rock: ['#97a1ac', '#5a646f'], ambient: 0.32, lightCol: '170,210,255' },
};
const hh = (x: number, y: number) => (((x * 73856093) ^ (y * 19349663)) >>> 0) % 1000;
type G = CanvasRenderingContext2D;
const rr = (g: G, x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };

/** the atlas: every static picture for one world, TS×TS each */
const FRAMES = ['floor0', 'floor1', 'floor2', 'floor3', 'top0', 'top1', 'top2', 'top3', 'face0', 'face1', 'face2', 'face3', 'earth0', 'earth1', 'earth2', 'crack', 'rock', 'gem', 'red', 'key', 'mallet', 'door', 'exit', 'chest', 'spikes', 'trap0', 'trap1', 'vent', 'plate0', 'plate1', 'check0', 'check1', 'gate0', 'gate1', 'icicle', 'ice', 'bridge', 'torch', 'shadow'] as const;
type Frame = (typeof FRAMES)[number];
const COLS = 8;

function paintFrame(g: G, f: Frame, p: Pal, w: WorldId, v: number) {
  const S = TS;
  const speck = (n: number, col: string, a: number, seed: number, r = 1.6) => { g.fillStyle = col; g.globalAlpha = a; for (let k = 0; k < n; k++) { const q = (seed * 31 + k * 97) % 997; g.beginPath(); g.arc((q * 7) % S, (q * 13) % S, r * (0.6 + (q % 5) / 5), 0, 7); g.fill(); } g.globalAlpha = 1; };
  switch (f) {
    case 'floor0': case 'floor1': case 'floor2': case 'floor3': {
      g.fillStyle = p.floor[v]; g.fillRect(0, 0, S, S);
      if (w === 'siberia') {
        const gr = g.createLinearGradient(0, 0, S, S); gr.addColorStop(0, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S);
        speck(10, '#ffffff', 0.35, v + 3, 1.2);
      } else {
        // flagstones
        g.strokeStyle = p.line; g.lineWidth = 2;
        g.strokeRect(1, 1, S - 2, S - 2);
        g.beginPath(); if (v % 2) { g.moveTo(S / 2, 1); g.lineTo(S / 2, S - 1); } else { g.moveTo(1, S / 2); g.lineTo(S - 1, S / 2); } g.stroke();
        speck(14, '#000000', 0.12, v + 1); speck(6, '#ffffff', 0.05, v + 9);
        if (w === 'angkor' && v === 3) { g.fillStyle = p.accent; g.globalAlpha = 0.35; g.beginPath(); g.ellipse(14, 50, 12, 6, 0.3, 0, 7); g.fill(); g.globalAlpha = 1; }
      }
      break;
    }
    case 'top0': case 'top1': case 'top2': case 'top3': {
      g.fillStyle = v % 2 ? p.top2 : p.top; g.fillRect(0, 0, S, S);
      if (w === 'siberia') {
        g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(S * 0.7, 0); g.lineTo(0, S * 0.5); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(10 + v * 9, 8); g.lineTo(24 + v * 6, 30); g.lineTo(16 + v * 7, 52); g.stroke();
      } else {
        g.strokeStyle = p.mortar; g.lineWidth = 3;
        g.strokeRect(1.5, 1.5, S - 3, S - 3);
        g.beginPath(); g.moveTo(0, S / 2); g.lineTo(S, S / 2); g.moveTo(S / 2 + (v % 2 ? 10 : -10), 0); g.lineTo(S / 2 + (v % 2 ? 10 : -10), S / 2); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(3, 3, S - 6, 4);
        speck(10, '#000', 0.14, v + 20);
        if (w === 'angkor' && v === 2) { g.fillStyle = p.accent; g.globalAlpha = 0.7; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(8 + k * 11, 6 + (k % 2) * 6, 7, 0, 7); g.fill(); } g.globalAlpha = 1; }
        if (w === 'angkor' && v === 3) { // a carved face
          g.strokeStyle = p.dark; g.lineWidth = 2.5; g.beginPath(); g.arc(22, 22, 5, Math.PI, 0); g.moveTo(37, 22); g.arc(42, 22, 5, Math.PI, 0); g.moveTo(24, 44); g.quadraticCurveTo(32, 50, 40, 44); g.moveTo(32, 28); g.lineTo(30, 38); g.stroke();
        }
      }
      break;
    }
    case 'face0': case 'face1': case 'face2': case 'face3': {
      paintFrame(g, (`top${v}` as Frame), p, w, v);
      // the front of the wall, seen from slightly above
      const fy = S * 0.42;
      const gr = g.createLinearGradient(0, fy, 0, S); gr.addColorStop(0, p.face); gr.addColorStop(1, p.dark);
      g.fillStyle = gr; g.fillRect(0, fy, S, S - fy);
      if (w === 'siberia') {
        g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(0, fy, S, 3);
        g.fillStyle = 'rgba(220,240,255,.85)'; for (let k = 0; k < 4; k++) { const x = 6 + k * 16 + (v * 5) % 7; g.beginPath(); g.moveTo(x, S - 2); g.lineTo(x + 4, S - 10 - ((k + v) % 3) * 4); g.lineTo(x + 8, S - 2); g.fill(); }
      } else {
        g.strokeStyle = p.mortar; g.lineWidth = 2;
        g.beginPath(); g.moveTo(0, fy + (S - fy) / 2); g.lineTo(S, fy + (S - fy) / 2);
        for (const x of v % 2 ? [S * 0.3, S * 0.8] : [S * 0.15, S * 0.6]) { g.moveTo(x, fy); g.lineTo(x, fy + (S - fy) / 2); g.moveTo(x + S * 0.22, fy + (S - fy) / 2); g.lineTo(x + S * 0.22, S); }
        g.stroke();
        g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, fy, S, 3);
        if (w === 'angkor' && v === 1) { g.strokeStyle = p.accent; g.lineWidth = 3; g.beginPath(); g.moveTo(12, fy); g.bezierCurveTo(4, fy + 14, 22, fy + 20, 12, S); g.moveTo(46, fy); g.bezierCurveTo(54, fy + 10, 40, fy + 24, 50, S); g.stroke(); }
      }
      break;
    }
    case 'earth0': case 'earth1': case 'earth2': {
      g.fillStyle = p.floor[v]; g.fillRect(0, 0, S, S);
      if (w === 'angkor') {
        for (let k = 0; k < 9; k++) { const q = (k * 37 + v * 11) % 64; const x = 6 + ((k * 23 + v * 7) % 52), y = 8 + ((k * 31 + v * 13) % 48); g.fillStyle = p.earth[k % 3]; g.beginPath(); g.ellipse(x, y, 13, 8, (q / 64) * Math.PI, 0, 7); g.fill(); }
        g.strokeStyle = p.earthHi; g.globalAlpha = 0.5; g.lineWidth = 1.5;
        for (let k = 0; k < 6; k++) { const x = 8 + ((k * 19 + v * 5) % 48), y = 10 + ((k * 29 + v * 3) % 44); g.beginPath(); g.moveTo(x - 6, y); g.quadraticCurveTo(x, y - 5, x + 6, y); g.stroke(); }
        g.globalAlpha = 1;
      } else if (w === 'bavaria') {
        g.fillStyle = p.earth[v]; rr(g, 2, 2, S - 4, S - 4, 10); g.fill();
        for (let k = 0; k < 8; k++) { const x = 8 + ((k * 23 + v * 9) % 48), y = 8 + ((k * 31 + v * 7) % 48); g.fillStyle = k % 2 ? '#8d6e63' : '#4e342e'; g.beginPath(); g.ellipse(x, y, 6, 4, k, 0, 7); g.fill(); }
        speck(16, '#3e2723', 0.4, v + 40, 1.4);
      } else {
        const gr = g.createRadialGradient(S * 0.4, S * 0.35, 4, S / 2, S / 2, S * 0.62); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#cddcec');
        g.fillStyle = gr; rr(g, 2, 4, S - 4, S - 6, 18); g.fill();
        g.fillStyle = 'rgba(120,160,200,.35)'; g.beginPath(); g.ellipse(S / 2, S - 8, S * 0.42, 6, 0, 0, 7); g.fill();
        speck(8, '#9ec5ea', 0.6, v + 50, 1.3);
      }
      break;
    }
    case 'crack': paintFrame(g, 'face1', p, w, 1); g.strokeStyle = 'rgba(0,0,0,.65)'; g.lineWidth = 3; g.beginPath(); g.moveTo(30, 4); g.lineTo(24, 20); g.lineTo(36, 30); g.lineTo(26, 46); g.lineTo(34, 60); g.moveTo(24, 20); g.lineTo(10, 26); g.moveTo(36, 30); g.lineTo(52, 34); g.stroke(); break;
    case 'rock': {
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(S / 2, S * 0.86, S * 0.38, S * 0.1, 0, 0, 7); g.fill();
      const gr = g.createRadialGradient(S * 0.36, S * 0.32, 4, S / 2, S / 2, S * 0.48); gr.addColorStop(0, p.rock[0]); gr.addColorStop(1, p.rock[1]);
      g.fillStyle = gr; g.beginPath(); g.moveTo(S * 0.12, S * 0.55); g.bezierCurveTo(S * 0.1, S * 0.18, S * 0.42, S * 0.06, S * 0.62, S * 0.1); g.bezierCurveTo(S * 0.92, S * 0.18, S * 0.94, S * 0.5, S * 0.88, S * 0.66); g.bezierCurveTo(S * 0.8, S * 0.9, S * 0.3, S * 0.94, S * 0.16, S * 0.78); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 2.5; g.stroke();
      g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(S * 0.3, S * 0.6); g.lineTo(S * 0.45, S * 0.52); g.lineTo(S * 0.5, S * 0.7); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(S * 0.36, S * 0.28, S * 0.12, S * 0.07, -0.5, 0, 7); g.fill();
      if (w === 'siberia') { g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(S * 0.5, S * 0.16, S * 0.26, S * 0.08, 0, 0, 7); g.fill(); }
      if (w === 'angkor') { g.fillStyle = 'rgba(110,150,50,.55)'; g.beginPath(); g.ellipse(S * 0.7, S * 0.7, S * 0.12, S * 0.06, 0.4, 0, 7); g.fill(); }
      break;
    }
    case 'gem': case 'red': {
      const c = f === 'gem' ? ['#9be7ff', '#39b8ff', '#1a73e8', '#0b3d91'] : ['#ffb3b3', '#ff4d4d', '#c41e3a', '#6b0f1a'];
      const glow = g.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S * 0.48); glow.addColorStop(0, f === 'gem' ? 'rgba(120,200,255,.45)' : 'rgba(255,90,90,.5)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = glow; g.fillRect(0, 0, S, S);
      const T = S * 0.2, M = S * 0.38, B = S * 0.86, L = S * 0.14, R = S * 0.86;
      const poly = (pts: number[], col: string) => { g.fillStyle = col; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let k = 2; k < pts.length; k += 2) g.lineTo(pts[k], pts[k + 1]); g.closePath(); g.fill(); };
      poly([L, M, S * 0.3, T, S * 0.7, T, R, M], c[1]);
      poly([S * 0.3, T, S * 0.42, M, S * 0.58, M, S * 0.7, T], c[0]);
      poly([L, M, S / 2, B, S * 0.42, M], c[2]);
      poly([S * 0.42, M, S / 2, B, S * 0.58, M], c[1]);
      poly([S * 0.58, M, S / 2, B, R, M], c[3]);
      g.strokeStyle = c[3]; g.lineWidth = 2; g.beginPath(); g.moveTo(L, M); g.lineTo(S * 0.3, T); g.lineTo(S * 0.7, T); g.lineTo(R, M); g.lineTo(S / 2, B); g.closePath(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.ellipse(S * 0.38, S * 0.28, 5, 2.5, -0.4, 0, 7); g.fill();
      break;
    }
    case 'key': {
      g.strokeStyle = '#7a5a00'; g.lineWidth = 9; g.lineCap = 'round';
      g.beginPath(); g.arc(S * 0.32, S * 0.5, S * 0.14, 0, 7); g.moveTo(S * 0.46, S * 0.5); g.lineTo(S * 0.86, S * 0.5); g.moveTo(S * 0.76, S * 0.5); g.lineTo(S * 0.76, S * 0.66); g.moveTo(S * 0.64, S * 0.5); g.lineTo(S * 0.64, S * 0.62); g.stroke();
      g.strokeStyle = '#f2c94c'; g.lineWidth = 5;
      g.beginPath(); g.arc(S * 0.32, S * 0.5, S * 0.14, 0, 7); g.moveTo(S * 0.46, S * 0.5); g.lineTo(S * 0.86, S * 0.5); g.moveTo(S * 0.76, S * 0.5); g.lineTo(S * 0.76, S * 0.66); g.moveTo(S * 0.64, S * 0.5); g.lineTo(S * 0.64, S * 0.62); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(S * 0.27, S * 0.42, 3, 0, 7); g.fill();
      break;
    }
    case 'mallet': {
      g.save(); g.translate(S / 2, S / 2); g.rotate(-0.6);
      g.fillStyle = '#8d6e63'; rr(g, -4, -6, 8, 34, 3); g.fill(); g.strokeStyle = '#3e2723'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#a1887f'; rr(g, -18, -22, 36, 18, 5); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(-16, -20, 32, 4);
      g.restore();
      break;
    }
    case 'door': {
      paintFrame(g, 'face2', p, w, 2);
      const wood = w === 'siberia' ? '#5d6d7e' : '#6d4c41';
      g.fillStyle = '#1b1510'; rr(g, S * 0.14, S * 0.1, S * 0.72, S * 0.9, 12); g.fill();
      g.fillStyle = wood; rr(g, S * 0.18, S * 0.14, S * 0.64, S * 0.86, 10); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; for (const x of [0.34, 0.5, 0.66]) { g.beginPath(); g.moveTo(S * x, S * 0.16); g.lineTo(S * x, S); g.stroke(); }
      g.fillStyle = '#9e9e9e'; g.fillRect(S * 0.18, S * 0.32, S * 0.64, 5); g.fillRect(S * 0.18, S * 0.74, S * 0.64, 5);
      g.fillStyle = '#f2c94c'; g.beginPath(); g.arc(S / 2, S * 0.54, 6, 0, 7); g.fill(); g.fillStyle = '#1b1510'; g.beginPath(); g.arc(S / 2, S * 0.53, 2.5, 0, 7); g.fill(); g.fillRect(S / 2 - 1.5, S * 0.53, 3, 7);
      break;
    }
    case 'exit': {
      paintFrame(g, 'face3', p, w, 3);
      g.fillStyle = p.dark; rr(g, S * 0.08, S * 0.04, S * 0.84, S * 0.96, S * 0.4); g.fill();
      g.fillStyle = p.top; rr(g, S * 0.12, S * 0.08, S * 0.76, S * 0.92, S * 0.36); g.fill();
      g.fillStyle = '#0d0a07'; rr(g, S * 0.22, S * 0.2, S * 0.56, S * 0.8, S * 0.28); g.fill();
      break;
    }
    case 'chest': {
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(S / 2, S * 0.88, S * 0.38, S * 0.08, 0, 0, 7); g.fill();
      g.fillStyle = '#7b4a24'; rr(g, S * 0.14, S * 0.36, S * 0.72, S * 0.48, 6); g.fill();
      g.fillStyle = '#9a6233'; rr(g, S * 0.12, S * 0.18, S * 0.76, S * 0.26, 10); g.fill();
      g.strokeStyle = '#3e2410'; g.lineWidth = 2.5; rr(g, S * 0.14, S * 0.36, S * 0.72, S * 0.48, 6); g.stroke(); rr(g, S * 0.12, S * 0.18, S * 0.76, S * 0.26, 10); g.stroke();
      g.fillStyle = '#e0b13a'; g.fillRect(S * 0.24, S * 0.18, 6, S * 0.66); g.fillRect(S * 0.68, S * 0.18, 6, S * 0.66);
      g.fillStyle = '#f2c94c'; rr(g, S * 0.42, S * 0.36, S * 0.16, S * 0.16, 3); g.fill(); g.fillStyle = '#3e2410'; g.fillRect(S * 0.49, S * 0.42, 3, 6);
      break;
    }
    case 'spikes': {
      paintFrame(g, 'floor0', p, w, 0);
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(4, S * 0.7, S - 8, S * 0.18);
      for (let k = 0; k < 4; k++) { const x = 8 + k * 13; const gr = g.createLinearGradient(x, 0, x + 12, 0); gr.addColorStop(0, '#eef2f5'); gr.addColorStop(1, '#7d8790'); g.fillStyle = gr; g.beginPath(); g.moveTo(x, S * 0.82); g.lineTo(x + 6, S * 0.18 + (k % 2) * 8); g.lineTo(x + 12, S * 0.82); g.fill(); }
      break;
    }
    case 'trap0': case 'trap1': {
      paintFrame(g, 'floor2', p, w, 2);
      g.fillStyle = '#5f646b'; rr(g, 6, 6, S - 12, S - 12, 6); g.fill(); g.strokeStyle = '#2a2d31'; g.lineWidth = 2; g.stroke();
      for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
        const cx = 16 + x * 16, cy = 16 + y * 16;
        g.fillStyle = '#16181b'; g.beginPath(); g.arc(cx, cy, 4, 0, 7); g.fill();
        if (f === 'trap1') { g.fillStyle = '#e8edf1'; g.beginPath(); g.moveTo(cx - 4, cy + 2); g.lineTo(cx, cy - 13); g.lineTo(cx + 4, cy + 2); g.fill(); }
      }
      break;
    }
    case 'vent': {
      paintFrame(g, 'floor1', p, w, 1);
      g.fillStyle = '#26282c'; rr(g, 8, 8, S - 16, S - 16, 6); g.fill();
      g.strokeStyle = '#6b6f75'; g.lineWidth = 3; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(14 + k * 12, 12); g.lineTo(14 + k * 12, S - 12); g.stroke(); }
      g.strokeStyle = '#8a2b2b'; g.lineWidth = 2; rr(g, 8, 8, S - 16, S - 16, 6); g.stroke();
      break;
    }
    case 'plate0': case 'plate1': {
      paintFrame(g, 'floor3', p, w, 3);
      const d = f === 'plate1' ? 3 : 0;
      g.fillStyle = '#2a2d31'; rr(g, 9, 12 + d, S - 18, S - 20, 6); g.fill();
      g.fillStyle = f === 'plate1' ? '#8b7d4a' : '#c9b56a'; rr(g, 11, 10 + d * 2, S - 22, S - 24, 5); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 2; g.stroke();
      break;
    }
    case 'check0': case 'check1': {
      paintFrame(g, 'floor0', p, w, 0);
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(S / 2, S * 0.86, S * 0.3, S * 0.08, 0, 0, 7); g.fill();
      g.fillStyle = w === 'siberia' ? '#5d7f9f' : '#8d7550'; rr(g, S * 0.3, S * 0.4, S * 0.4, S * 0.46, 6); g.fill();
      g.fillStyle = w === 'siberia' ? '#7f9fbf' : '#b0946a'; rr(g, S * 0.24, S * 0.3, S * 0.52, S * 0.14, 5); g.fill();
      g.fillStyle = '#1b1510'; g.beginPath(); g.arc(S / 2, S * 0.62, 5, 0, 7); g.fill();
      if (f === 'check1') { g.fillStyle = '#ffd166'; g.beginPath(); g.arc(S / 2, S * 0.62, 3, 0, 7); g.fill(); }
      break;
    }
    case 'gate0': case 'gate1': {
      paintFrame(g, 'floor1', p, w, 1);
      g.fillStyle = p.dark; g.fillRect(0, 0, 6, S); g.fillRect(S - 6, 0, 6, S);
      const lift = f === 'gate1' ? S * 0.72 : 0;
      g.strokeStyle = '#2a2d31'; g.lineWidth = 6;
      for (let k = 0; k < 4; k++) { const x = 12 + k * 13; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, S - lift); g.stroke(); }
      g.strokeStyle = '#8a9096'; g.lineWidth = 3.5;
      for (let k = 0; k < 4; k++) { const x = 12 + k * 13; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, S - lift); g.stroke(); }
      g.fillStyle = '#5c6168'; g.fillRect(6, S * 0.3 - lift * 0.4, S - 12, 6); if (!lift) g.fillRect(6, S * 0.7, S - 12, 6);
      if (!lift) for (let k = 0; k < 4; k++) { g.fillStyle = '#8a9096'; g.beginPath(); g.moveTo(9 + k * 13, S - 2); g.lineTo(12 + k * 13, S + 4); g.lineTo(15 + k * 13, S - 2); g.fill(); }
      break;
    }
    case 'icicle': {
      const gr = g.createLinearGradient(0, 0, S, 0); gr.addColorStop(0, '#d8f1ff'); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(1, '#8cc8ee');
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(S * 0.18, 0); g.lineTo(S * 0.82, 0); g.lineTo(S * 0.52, S * 0.95); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(S * 0.1, 0); g.lineTo(S * 0.3, 0); g.lineTo(S * 0.2, S * 0.4); g.fill();
      g.beginPath(); g.moveTo(S * 0.7, 0); g.lineTo(S * 0.92, 0); g.lineTo(S * 0.82, S * 0.5); g.fill();
      g.strokeStyle = 'rgba(70,140,190,.6)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(S * 0.18, 0); g.lineTo(S * 0.52, S * 0.95); g.lineTo(S * 0.82, 0); g.stroke();
      break;
    }
    case 'ice': {
      const gr = g.createLinearGradient(0, 0, S, S); gr.addColorStop(0, '#d9f3ff'); gr.addColorStop(1, '#8fd0f2');
      g.fillStyle = gr; g.fillRect(0, 0, S, S);
      g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2; g.beginPath(); g.moveTo(8, 22); g.lineTo(22, 8); g.moveTo(10, 40); g.lineTo(40, 10); g.moveTo(36, 56); g.lineTo(56, 36); g.stroke();
      g.strokeStyle = 'rgba(80,150,200,.35)'; g.lineWidth = 1; g.strokeRect(0.5, 0.5, S - 1, S - 1);
      break;
    }
    case 'bridge': {
      g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(S / 2, S * 0.58, S * 0.46, S * 0.36, 0, 0, 7); g.fill();
      const gr = g.createRadialGradient(S * 0.4, S * 0.4, 3, S / 2, S / 2, S * 0.5); gr.addColorStop(0, p.rock[0]); gr.addColorStop(1, p.rock[1]);
      g.fillStyle = gr; g.beginPath(); g.ellipse(S / 2, S / 2, S * 0.44, S * 0.34, 0, 0, 7); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; g.stroke();
      g.fillStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.ellipse(S * 0.4, S * 0.36, S * 0.16, S * 0.08, -0.3, 0, 7); g.fill();
      break;
    }
    case 'torch': {
      g.fillStyle = '#4e342e'; g.fillRect(S * 0.45, S * 0.45, S * 0.1, S * 0.3);
      g.fillStyle = '#9e9e9e'; g.fillRect(S * 0.38, S * 0.42, S * 0.24, S * 0.06);
      break;
    }
    case 'shadow': { const gr = g.createLinearGradient(0, 0, 0, S * 0.35); gr.addColorStop(0, 'rgba(0,0,0,.42)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S * 0.35); break; }
  }
}

const atlases = new Map<WorldId, HTMLCanvasElement>();
function atlas(w: WorldId) {
  let c = atlases.get(w);
  if (c) return c;
  c = document.createElement('canvas'); c.width = COLS * TS; c.height = Math.ceil(FRAMES.length / COLS) * TS;
  const g = c.getContext('2d');
  if (!g) return c;
  FRAMES.forEach((f, i) => { g.save(); g.translate((i % COLS) * TS, Math.floor(i / COLS) * TS); g.beginPath(); g.rect(0, 0, TS, TS); g.clip(); paintFrame(g, f, PAL[w], w, +(f.match(/\d$/)?.[0] ?? 0)); g.restore(); });
  atlases.set(w, c);
  return c;
}
/** the same tiles at the size in which they are shown */
let small: { w: WorldId; ts: number; c: HTMLCanvasElement } | null = null;
function scaled(w: WorldId, ts: number) {
  const A = atlas(w); if (ts === TS) return A; if (small && small.w === w && small.ts === ts) return small.c;
  const c = small?.c ?? document.createElement('canvas'), rows = Math.ceil(FRAMES.length / COLS); c.width = COLS * ts; c.height = rows * ts; const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high';
  for (let i = 0; i < FRAMES.length; i++) { const x = i % COLS, y = Math.floor(i / COLS); g.drawImage(A, x * TS, y * TS, TS, TS, x * ts, y * ts, ts, ts); }
  small = { w, ts, c }; return c;
}
const FI = new Map<string, number>(FRAMES.map((f, i) => [f, i]));

interface Particle { x: number; y: number; vx: number; vy: number; t: number; life: number; col: string; size: number; grav: number }
interface Popup { x: number; y: number; t: number; text: string; col: string }

/** a soft round light, painted once for each colour */
const glows = new Map<string, HTMLCanvasElement>();
function glow(rgb: string) {
  let c = glows.get(rgb); if (c) return c; c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, l = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  l.addColorStop(0, `rgba(${rgb},1)`); l.addColorStop(0.55, `rgba(${rgb},${rgb === '0,0,0' ? 0.6 : 0.45})`); l.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = l; g.fillRect(0, 0, 128, 128); glows.set(rgb, c); return c;
}
/** the picture gets darker towards its edges */
let dark: HTMLCanvasElement | null = null;
function edges(W: number, H: number) {
  const w = Math.max(1, Math.round(W / 8)), h = Math.max(1, Math.round(H / 8)); if (dark && dark.width === w && dark.height === h) return dark; dark ??= document.createElement('canvas'); dark.width = w; dark.height = h;
  const g = dark.getContext('2d')!, l = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75); l.addColorStop(0, 'rgba(0,0,0,0)'); l.addColorStop(1, 'rgba(0,0,0,.45)'); g.fillStyle = l; g.fillRect(0, 0, w, h); return dark;
}

export class Renderer {
  parts: Particle[] = []; pops: Popup[] = []; private light: HTMLCanvasElement = document.createElement('canvas');
  camX = 0; camY = 0; private snapped = false; lit = new Set<number>(); deathT = 0;
  constructor(public world: WorldId) {}
  reset() { this.parts = []; this.pops = []; this.snapped = false; this.lit.clear(); this.deathT = 0; }
  burst(x: number, y: number, col: string, n: number, speed = 3, grav = 6, size = 3) {
    for (let k = 0; k < n; k++) { const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random()); this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - speed * 0.4, t: 0, life: 0.5 + Math.random() * 0.5, col, size: size * (0.5 + Math.random()), grav }); }
  }
  pop(x: number, y: number, text: string, col = '#ffffff') { this.pops.push({ x, y, t: 0, text, col }); }
  /** draw one frame; k is 0…1 through the current tick */
  /** W and H are pixels of the canvas, of which there are q to a CSS pixel */
  draw(g: G, W: number, H: number, s: St, prev: St, k: number, now: number, dt: number, q = 1) {
    const p = PAL[this.world], w = this.world; W /= q; H /= q;
    const css = Math.max(30, Math.min(72, Math.floor(Math.min(W / Math.min(s.w, H > W ? 9.5 : 15), H / Math.min(s.h, H > W ? 13 : 10.5)))));
    const ts = Math.max(8, Math.round(css * q)), A = scaled(w, ts); W *= q; H *= q;   // whole pixels: then a tile is only copied, not scaled again
    const ease = Math.min(1, k);   // steady: easing here would make him stop at every tile and rush in between
    const ppx = prev.px + (s.px - prev.px) * ease, ppy = prev.py + (s.py - prev.py) * ease;
    // camera: follow the explorer, keep inside the map
    const viewW = W / ts, viewH = H / ts;
    let tx = ppx + 0.5 - viewW / 2, ty = ppy + 0.5 - viewH / 2;
    tx = s.w <= viewW ? (s.w - viewW) / 2 : Math.max(0, Math.min(s.w - viewW, tx));
    ty = s.h <= viewH ? (s.h - viewH) / 2 : Math.max(0, Math.min(s.h - viewH, ty));
    if (!this.snapped) { this.camX = tx; this.camY = ty; this.snapped = true; }
    const kk = 1 - Math.exp(-dt * 8); this.camX += (tx - this.camX) * kk; this.camY += (ty - this.camY) * kk;
    const ox = Math.round(-this.camX * ts), oy = Math.round(-this.camY * ts);
    g.fillStyle = p.bg; g.fillRect(0, 0, W, H);
    const x0 = Math.max(0, Math.floor(this.camX) - 1), x1 = Math.min(s.w - 1, Math.ceil(this.camX + viewW) + 1);
    const y0 = Math.max(0, Math.floor(this.camY) - 1), y1 = Math.min(s.h - 1, Math.ceil(this.camY + viewH) + 1);
    const tile = (f: string, x: number, y: number, alpha = 1, scale = 1, dy = 0) => {
      const i = FI.get(f)!; const sx = (i % COLS) * ts, sy = Math.floor(i / COLS) * ts;
      if (alpha !== 1) g.globalAlpha = alpha;
      const d = ts * scale;
      g.drawImage(A, sx, sy, ts, ts, ox + x * ts + (ts - d) / 2, oy + y * ts + (ts - d) / 2 + dy, d, d);
      if (alpha !== 1) g.globalAlpha = 1;
    };
    const isWall = (x: number, y: number) => x < 0 || y < 0 || x >= s.w || y >= s.h || s.obj[y * s.w + x] === '#' || s.obj[y * s.w + x] === '%';
    const open = gatesOpen(s), exitOpen = s.gems >= s.need;
    // where things are moving this tick
    const moving = new Map<number, [number, string]>();
    for (const [from, to, what] of s.anim) if (what.length === 1 && what !== 'x') moving.set(to, [from, what]);
    // ---- floors
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * s.w + x, f = s.floor[i], X = ox + x * ts, Y = oy + y * ts;
      if (isWall(x, y) && s.obj[i] !== '%') continue;
      if (f === '~' || f === 'b') {
        g.fillStyle = p.water; g.fillRect(X, Y, ts + 1, ts + 1);
        g.strokeStyle = p.waterHi; g.globalAlpha = 0.45; g.lineWidth = Math.max(1, ts / 28);
        for (let r = 0; r < 2; r++) { const ph = now * 1.4 + (hh(x, y) % 10) + r * 3.1; const wx = X + ts * (0.25 + 0.5 * ((Math.sin(ph) + 1) / 2)), wy = Y + ts * (0.3 + r * 0.4); g.beginPath(); g.moveTo(wx - ts * 0.18, wy); g.quadraticCurveTo(wx, wy - ts * 0.08, wx + ts * 0.18, wy); g.stroke(); }
        g.globalAlpha = 1;
        // shore lines next to dry tiles
        g.fillStyle = 'rgba(255,255,255,.22)';
        if (y > 0 && s.floor[i - s.w] !== '~' && s.floor[i - s.w] !== 'b') g.fillRect(X, Y, ts, Math.max(2, ts / 16));
        if (w === 'siberia' && hh(x, y) % 4 === 0) { g.fillStyle = 'rgba(230,246,255,.8)'; g.beginPath(); g.ellipse(X + ts * 0.5 + Math.sin(now + x) * ts * 0.1, Y + ts * 0.55, ts * 0.22, ts * 0.12, 0.3, 0, 7); g.fill(); }
        if (f === 'b') tile('bridge', x, y);
        continue;
      }
      if (f === '=') tile('ice', x, y);
      else tile(`floor${hh(x, y) % 4}`, x, y);
      if (f === '_') tile(s.obj[i] !== ' ' || (s.px === x && s.py === y) ? 'plate1' : 'plate0', x, y);
      else if (f === 'S') tile(this.lit.has(i) ? 'check1' : 'check0', x, y);
      else if (f === 't') tile(trapUp(s, i) ? 'trap1' : 'trap0', x, y);
      else if (f === 'F') tile('vent', x, y);
      if (y > 0 && isWall(x, y - 1)) tile('shadow', x, y);
    }
    // ---- walls, earth and things, row by row so fronts overlap correctly
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * s.w + x, c = s.obj[i];
      if (c === ' ') continue;
      if (c === '#') { tile(`${isWall(x, y + 1) ? 'top' : 'face'}${hh(x, y) % 4}`, x, y); if (w === 'bavaria' && !isWall(x, y + 1) && hh(x, y) % 9 === 0) this.torch(g, ox + x * ts, oy + y * ts, ts, now); continue; }
      if (c === '%') { tile('crack', x, y); continue; }
      if (c === '.') { tile(`earth${hh(x, y) % 3}`, x, y); continue; }
      if (moving.has(i)) continue;
      this.thing(g, tile, c, x, y, ts, ox, oy, now, exitOpen, open);
    }
    // ---- moving rocks, gems and icicles
    for (const [to, [from, c]] of moving) {
      const fx = from % s.w, fy = Math.floor(from / s.w), txx = to % s.w, tyy = Math.floor(to / s.w);
      const x = fx + (txx - fx) * ease, y = fy + (tyy - fy) * ease;
      const sinking = s.obj[to] === ' ' && s.floor[to] === 'b';
      if (sinking) { tile(c === 'O' ? 'rock' : c === '*' ? 'gem' : c === '$' ? 'red' : 'icicle', x, y, 1 - ease * 0.7, 1 - ease * 0.3); continue; }
      if (c === 'O' && txx !== fx) { // rolling
        const i = FI.get('rock')!, sx = (i % COLS) * ts, sy = Math.floor(i / COLS) * ts;
        g.save(); g.translate(ox + (x + 0.5) * ts, oy + (y + 0.5) * ts); g.rotate((x - fx) * Math.PI * 0.9 * Math.sign(txx - fx)); g.drawImage(A, sx, sy, ts, ts, -ts / 2, -ts / 2, ts, ts); g.restore();
      } else this.thing(g, (f, xx, yy, a, sc, dy) => tile(f, xx, yy, a, sc, dy), c, x, y, ts, ox, oy, now, exitOpen, open);
    }
    // ---- creatures
    const went = new Map<number, number>();
    for (const [from, to, what] of s.anim) if (what.length > 1) went.set(to, from);
    for (const m of s.mons) {
      const from = went.get(m.y * s.w + m.x) ?? m.y * s.w + m.x, fx = from % s.w, fy = Math.floor(from / s.w);
      const x = fx + (m.x - fx) * ease, y = fy + (m.y - fy) * ease;
      this.creature(g, m.k, ox + (x + 0.5) * ts, oy + (y + 0.5) * ts, ts, m.d, now, m.y);
    }
    // ---- the explorer
    const dead = !!s.dead;
    if (!dead || this.deathT < 0.9) this.explorer(g, ox + (ppx + 0.5) * ts, oy + (ppy + 0.5) * ts, ts, s, prev, k, now, dead);
    // ---- fire on top
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * s.w + x;
      if (s.floor[i] === 'F' && fireOn(s, i)) this.flame(g, ox + x * ts, oy + y * ts, ts, now + x);
    }
    // ---- particles and popups
    for (const q of this.parts) { q.t += dt; q.vy += q.grav * dt; q.x += q.vx * dt; q.y += q.vy * dt; }
    this.parts = this.parts.filter((q) => q.t < q.life);
    for (const q of this.parts) { g.globalAlpha = Math.max(0, 1 - q.t / q.life); g.fillStyle = q.col; const z = q.size * (ts / css); g.fillRect(ox + q.x * ts - z / 2, oy + q.y * ts - z / 2, z, z); }
    g.globalAlpha = 1;
    // ---- light
    if (p.ambient > 0.05) {
      // light is soft, so a quarter of the size is enough
      const L = this.light, Q = 4, lw = Math.ceil(W / Q), lh = Math.ceil(H / Q); if (L.width !== lw || L.height !== lh) { L.width = lw; L.height = lh; }
      const lg = L.getContext('2d')!; lg.setTransform(1 / Q, 0, 0, 1 / Q, 0, 0);
      lg.globalCompositeOperation = 'source-over'; lg.clearRect(0, 0, W, H);
      lg.fillStyle = `rgba(4,6,14,${p.ambient})`; lg.fillRect(0, 0, W, H);
      lg.globalCompositeOperation = 'destination-out';
      const hole = (x: number, y: number, r: number, a = 1) => { lg.globalAlpha = a; lg.drawImage(glow('0,0,0'), x - r, y - r, r * 2, r * 2); lg.globalAlpha = 1; };
      hole(ox + (ppx + 0.5) * ts, oy + (ppy + 0.5) * ts, ts * (w === 'bavaria' ? 4.2 : 5.5));
      const glows: [number, number, number][] = [];
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const i = y * s.w + x, c = s.obj[i], f = s.floor[i];
        if (c === '#' && w === 'bavaria' && !isWall(x, y + 1) && hh(x, y) % 9 === 0) glows.push([x + 0.5, y + 0.4, 3.2 + Math.sin(now * 9 + x) * 0.15]);
        else if (c === 'E' && exitOpen) glows.push([x + 0.5, y + 0.5, 2.6]);
        else if (c === '*' || c === '$') glows.push([x + 0.5, y + 0.5, 0.9]);
        else if (f === 'F' && fireOn(s, i)) glows.push([x + 0.5, y + 0.3, 2.4]);
        else if (f === 'S' && this.lit.has(i)) glows.push([x + 0.5, y + 0.5, 1.8]);
      }
      for (const [x, y, r] of glows) hole(ox + x * ts, oy + y * ts, r * ts, 0.85);
      g.drawImage(L, 0, 0, lw * Q, lh * Q);
      // a warm tint where the torches burn
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.16; for (const [x, y, r] of glows) { if (r < 2) continue; const R = r * ts * 0.7; g.drawImage(glow(p.lightCol), ox + x * ts - R, oy + y * ts - R, R * 2, R * 2); } g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    } else {
      g.drawImage(edges(W, H), 0, 0, W, H);
    }
    for (const q of this.pops) q.t += dt;
    this.pops = this.pops.filter((q) => q.t < 1.1);
    g.textAlign = 'center'; g.font = `800 ${Math.round(ts * 0.36)}px 'JetBrains Mono', monospace`;
    for (const q of this.pops) { const X = ox + (q.x + 0.5) * ts, Y = oy + (q.y + 0.2 - q.t * 0.9) * ts; g.globalAlpha = Math.min(1, 2.2 - q.t * 2); g.fillStyle = '#000'; g.fillText(q.text, X + 2, Y + 2); g.fillStyle = q.col; g.fillText(q.text, X, Y); }
    g.globalAlpha = 1;
    if (dead) this.deathT += dt; else this.deathT = 0;
    return ts;
  }
  private thing(g: G, tile: (f: string, x: number, y: number, a?: number, sc?: number, dy?: number) => void, c: string, x: number, y: number, ts: number, ox: number, oy: number, now: number, exitOpen: boolean, open: boolean) {
    switch (c) {
      case 'O': tile('rock', x, y); break;
      case '*': case '$': {
        const bob = Math.sin(now * 2.5 + x * 1.3 + y) * ts * 0.03;
        tile(c === '*' ? 'gem' : 'red', x, y, 1, 0.92, bob);
        const tw = (now * 0.8 + x * 0.37 + y * 0.61) % 3;
        if (tw < 0.35) { const a = Math.sin((tw / 0.35) * Math.PI), X = ox + (x + 0.66) * ts, Y = oy + (y + 0.3) * ts + bob, r = ts * 0.16 * a; g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = Math.max(1, ts / 32); g.beginPath(); g.moveTo(X - r, Y); g.lineTo(X + r, Y); g.moveTo(X, Y - r); g.lineTo(X, Y + r); g.stroke(); }
        break;
      }
      case 'K': tile('key', x, y, 1, 0.9, Math.sin(now * 3 + x) * ts * 0.04); break;
      case 'M': tile('mallet', x, y, 1, 0.9); break;
      case 'D': tile('door', x, y); break;
      case 'C': case 'H': tile('chest', x, y); break;
      case '^': tile('spikes', x, y); break;
      case 'I': tile('icicle', x, y); break;
      case '|': tile(open ? 'gate1' : 'gate0', x, y); break;
      case 'E': {
        tile('exit', x, y);
        const X = ox + (x + 0.5) * ts, Y = oy + (y + 0.62) * ts;
        if (exitOpen) {
          const gr = g.createRadialGradient(X, Y, 1, X, Y, ts * 0.36); gr.addColorStop(0, '#fffbe0'); gr.addColorStop(0.5, '#ffd166'); gr.addColorStop(1, 'rgba(255,170,40,.15)');
          g.fillStyle = gr; rr(g, ox + (x + 0.22) * ts, oy + (y + 0.2) * ts, ts * 0.56, ts * 0.8, ts * 0.28); g.fill();
          g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = Math.max(1, ts / 30); g.beginPath(); for (let a = 0; a < 6; a += 0.2) { const r = ts * 0.04 * a; const px = X + Math.cos(a * 2 + now * 3) * r, py = Y - ts * 0.08 + Math.sin(a * 2 + now * 3) * r; if (a === 0) g.moveTo(px, py); else g.lineTo(px, py); } g.stroke();
        } else { g.fillStyle = 'rgba(120,120,120,.6)'; g.font = `800 ${Math.round(ts * 0.26)}px 'JetBrains Mono', monospace`; g.textAlign = 'center'; g.fillText('✦', X, Y); }
        break;
      }
    }
  }
  private torch(g: G, X: number, Y: number, ts: number, now: number) {
    g.fillStyle = '#3e2723'; g.fillRect(X + ts * 0.44, Y + ts * 0.5, ts * 0.12, ts * 0.32);
    const f = Math.sin(now * 14 + X) * 0.08;
    const gr = g.createRadialGradient(X + ts / 2, Y + ts * 0.44, 1, X + ts / 2, Y + ts * 0.44, ts * 0.22); gr.addColorStop(0, '#fff3c4'); gr.addColorStop(0.5, '#ffb347'); gr.addColorStop(1, 'rgba(255,90,0,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(X + ts / 2, Y + ts * (0.4 + f), ts * 0.14, ts * 0.22, 0, 0, 7); g.fill();
  }
  private flame(g: G, X: number, Y: number, ts: number, t: number) {
    for (let k = 0; k < 3; k++) {
      const h = ts * (0.9 + 0.25 * Math.sin(t * 20 + k * 2)), w = ts * (0.34 - k * 0.08);
      const gr = g.createLinearGradient(0, Y + ts, 0, Y + ts - h); gr.addColorStop(0, k ? '#fff3c4' : '#ff7b00'); gr.addColorStop(0.6, k ? '#ffd166' : '#ff4500'); gr.addColorStop(1, 'rgba(255,60,0,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(X + ts / 2 - w, Y + ts * 0.9); g.quadraticCurveTo(X + ts / 2 - w * 0.6, Y + ts - h * 0.6, X + ts / 2 + Math.sin(t * 12 + k) * ts * 0.06, Y + ts - h); g.quadraticCurveTo(X + ts / 2 + w * 0.6, Y + ts - h * 0.6, X + ts / 2 + w, Y + ts * 0.9); g.fill();
    }
  }
  private creature(g: G, k: string, X: number, Y: number, ts: number, d: number, now: number, row: number) {
    g.save(); g.translate(X, Y);
    const u = ts / 64;
    g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(0, 24 * u, 22 * u, 6 * u, 0, 0, 7); g.fill();
    if (k === 'snake') {
      g.scale(d >= 0 ? 1 : -1, 1);
      g.strokeStyle = '#1b5e20'; g.lineWidth = 14 * u; g.lineCap = 'round'; g.lineJoin = 'round';
      const wv = Math.sin(now * 10) * 5 * u;
      g.beginPath(); g.moveTo(-24 * u, 14 * u); g.bezierCurveTo(-14 * u, 4 * u + wv, -4 * u, 24 * u - wv, 8 * u, 12 * u + wv * 0.5); g.lineTo(14 * u, 4 * u); g.stroke();
      g.strokeStyle = '#43a047'; g.lineWidth = 10 * u; g.stroke();
      g.strokeStyle = '#c5e1a5'; g.lineWidth = 2 * u; g.setLineDash([4 * u, 5 * u]); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#2e7d32'; g.beginPath(); g.ellipse(18 * u, 0, 11 * u, 8 * u, -0.3, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(21 * u, -3 * u, 3 * u, 0, 7); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.arc(22 * u, -3 * u, 1.6 * u, 0, 7); g.fill();
      if (Math.sin(now * 7) > 0.3) { g.strokeStyle = '#e53935'; g.lineWidth = 2 * u; g.beginPath(); g.moveTo(28 * u, 2 * u); g.lineTo(34 * u, 3 * u); g.lineTo(37 * u, 0); g.moveTo(34 * u, 3 * u); g.lineTo(37 * u, 6 * u); g.stroke(); }
    } else if (k === 'spider') {
      g.strokeStyle = 'rgba(220,220,230,.5)'; g.lineWidth = 1.2 * u; g.beginPath(); g.moveTo(0, -12 * u); g.lineTo(0, -ts * (row + 1)); g.stroke();
      g.strokeStyle = '#1c1c22'; g.lineWidth = 3 * u;
      for (const s of [-1, 1]) for (let l = 0; l < 4; l++) { const a = Math.sin(now * 16 + l) * 4 * u; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(s * (14 + l * 2) * u, (-14 + l * 8) * u + a, s * (24 + l * 2) * u, (-4 + l * 9) * u); g.stroke(); }
      g.fillStyle = '#2b2338'; g.beginPath(); g.ellipse(0, 4 * u, 13 * u, 15 * u, 0, 0, 7); g.fill();
      g.fillStyle = '#4a3a63'; g.beginPath(); g.arc(0, -8 * u, 9 * u, 0, 7); g.fill();
      g.fillStyle = '#e53935'; for (const ex of [-4, -1.3, 1.3, 4]) { g.beginPath(); g.arc(ex * u, -9 * u, 1.8 * u, 0, 7); g.fill(); }
      g.strokeStyle = '#b71c1c'; g.lineWidth = 2 * u; g.beginPath(); g.moveTo(-6 * u, 2 * u); g.lineTo(6 * u, 10 * u); g.moveTo(6 * u, 2 * u); g.lineTo(-6 * u, 10 * u); g.stroke();
    } else {
      g.scale(d >= 0 ? 1 : -1, 1);
      const step = Math.sin(now * 8) * 4 * u;
      g.fillStyle = '#5c6168'; g.fillRect(-9 * u, 10 * u, 7 * u, 14 * u + step); g.fillRect(2 * u, 10 * u, 7 * u, 14 * u - step);
      const gr = g.createLinearGradient(-14 * u, 0, 14 * u, 0); gr.addColorStop(0, '#8a9096'); gr.addColorStop(0.5, '#d0d5da'); gr.addColorStop(1, '#6b7177');
      g.fillStyle = gr; rr(g, -13 * u, -12 * u, 26 * u, 26 * u, 6 * u); g.fill();
      g.fillStyle = '#9aa0a6'; g.beginPath(); g.arc(0, -18 * u, 11 * u, 0, 7); g.fill();
      g.fillStyle = '#1c1c22'; g.fillRect(-2 * u, -20 * u, 12 * u, 3 * u);
      g.fillStyle = '#b71c1c'; g.beginPath(); g.moveTo(-2 * u, -29 * u); g.quadraticCurveTo(-12 * u, -34 * u, -16 * u, -24 * u); g.lineTo(-4 * u, -26 * u); g.fill();
      g.fillStyle = '#8a2b2b'; rr(g, -20 * u, -8 * u, 12 * u, 20 * u, 4 * u); g.fill(); g.strokeStyle = '#f2c94c'; g.lineWidth = 2 * u; g.stroke();
      g.strokeStyle = '#e0e4e8'; g.lineWidth = 3 * u; g.beginPath(); g.moveTo(12 * u, 0); g.lineTo(30 * u, -14 * u); g.stroke(); g.strokeStyle = '#6d4c41'; g.lineWidth = 4 * u; g.beginPath(); g.moveTo(10 * u, 2 * u); g.lineTo(14 * u, -2 * u); g.stroke();
    }
    g.restore();
  }
  private explorer(g: G, X: number, Y: number, ts: number, s: St, prev: St, k: number, now: number, dead: boolean) {
    const u = ts / 64, moving = s.px !== prev.px || s.py !== prev.py, face = s.face;
    const walk = moving ? Math.sin(k * Math.PI * 2) : 0, bob = moving ? Math.abs(Math.sin(k * Math.PI)) * -3 * u : Math.sin(now * 2) * 0.8 * u;
    const pushing = s.ev.includes('push');
    g.save(); g.translate(X, Y + bob);
    if (dead) { g.rotate(Math.min(1.4, this.deathT * 3)); g.globalAlpha = Math.max(0, 1 - this.deathT); }
    g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(0, 26 * u - bob, 16 * u, 5 * u, 0, 0, 7); g.fill();
    g.scale(face >= 0 ? 1 : -1, 1);
    if (pushing) g.rotate(0.12);
    // legs and boots
    g.fillStyle = '#5d4630'; g.fillRect(-8 * u, 10 * u, 6 * u, 12 * u + walk * 3 * u); g.fillRect(2 * u, 10 * u, 6 * u, 12 * u - walk * 3 * u);
    g.fillStyle = '#3e2a1a'; rr(g, -10 * u, 20 * u + walk * 3 * u, 9 * u, 6 * u, 2 * u); g.fill(); rr(g, 1 * u, 20 * u - walk * 3 * u, 9 * u, 6 * u, 2 * u); g.fill();
    // backpack, body and belt
    g.fillStyle = '#7b5e3b'; rr(g, -15 * u, -8 * u, 9 * u, 18 * u, 3 * u); g.fill();
    g.fillStyle = '#c8a96e'; rr(g, -9 * u, -10 * u, 18 * u, 22 * u, 5 * u); g.fill();
    g.fillStyle = '#6d4c41'; g.fillRect(-9 * u, 6 * u, 18 * u, 3 * u); g.fillStyle = '#f2c94c'; g.fillRect(-1 * u, 6 * u, 3 * u, 3 * u);
    // arm
    g.strokeStyle = '#c8a96e'; g.lineWidth = 6 * u; g.lineCap = 'round';
    g.beginPath(); g.moveTo(4 * u, -6 * u); g.lineTo(pushing ? 18 * u : 10 * u + walk * 2 * u, pushing ? -4 * u : 6 * u); g.stroke();
    g.fillStyle = '#f1c27d'; g.beginPath(); g.arc(pushing ? 19 * u : 10 * u + walk * 2 * u, pushing ? -4 * u : 7 * u, 3.5 * u, 0, 7); g.fill();
    // head and pith helmet
    g.fillStyle = '#f1c27d'; g.beginPath(); g.arc(2 * u, -17 * u, 8 * u, 0, 7); g.fill();
    g.fillStyle = '#000'; g.beginPath(); g.arc(6 * u, -17 * u, 1.5 * u, 0, 7); g.fill();
    g.fillStyle = '#e8dcb5'; g.beginPath(); g.ellipse(1 * u, -22 * u, 14 * u, 4 * u, 0, 0, 7); g.fill();
    g.fillStyle = '#f3e9c8'; g.beginPath(); g.arc(1 * u, -23 * u, 9 * u, Math.PI, 0); g.fill();
    g.fillStyle = '#8d6e63'; g.fillRect(-8 * u, -24 * u, 18 * u, 2.5 * u);
    g.restore();
  }
}

/** a little picture of the start of a map, for the world cards */
export function preview(c: HTMLCanvasElement, s: St, world: WorldId) {
  const g = c.getContext('2d');
  if (!g) return;
  new Renderer(world).draw(g, c.width, c.height, s, s, 1, 0.5, 0.016);
}
