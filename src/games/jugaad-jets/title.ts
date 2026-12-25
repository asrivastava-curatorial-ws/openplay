/** Jugaad Jets — the title picture: a sunburst, the old town and a few robots out for a flight. */
import { Sheet, newCanvas, robot, type C } from './art';
import { Fx, shout } from './fx';
import { themeOf } from './scenery';

const sheet = new Sheet(2.5); let back: HTMLCanvasElement | null = null, backKey = '';
export class Title {
  fx = new Fx(sheet); t = 0;
  draw(c: C, dt: number, w: number, h: number, k: number, look: number, paint: number, logo: { x: number; y: number; s: number }) {
    this.t += dt; const t = this.t, key = `${w}x${h}x${k}`;
    if (key !== backKey || !back) { back = newCanvas(w * k, h * k); const b = back.getContext('2d')!, L = themeOf('chhat').layers, z = Math.max(0.55, h / 900); b.scale(k, k); for (const l of L) { b.save(); b.scale(z, z); l.draw(b, w / z, h / z); b.restore(); } const g = b.createLinearGradient(0, h * 0.55, 0, h); g.addColorStop(0, 'rgba(29,17,40,0)'); g.addColorStop(1, 'rgba(29,17,40,.72)'); b.fillStyle = g; b.fillRect(0, 0, w, h); backKey = key; }
    c.setTransform(k, 0, 0, k, 0, 0); c.drawImage(back, 0, 0, w, h);
    // turning rays behind the name
    c.save(); c.translate(logo.x, logo.y); c.rotate(t * 0.05); c.fillStyle = 'rgba(255,236,170,.16)'; c.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; c.moveTo(0, 0); c.lineTo(Math.cos(a) * 2000, Math.sin(a) * 2000); c.lineTo(Math.cos(a + 0.19) * 2000, Math.sin(a + 0.19) * 2000); } c.fill(); c.restore();
    const S = Math.max(0.8, Math.min(1.9, Math.min(w, h) / 420)), crew: [number, number, number, number, number, number][] = [[look, paint, 0.15, 0.62, 1.5, 0], [(look + 3) % 8, (paint + 3) % 10, 0.86, 0.3, 1.05, 2], [(look + 5) % 8, (paint + 6) % 10, 0.92, 0.72, 1.2, 4], [(look + 1) % 8, (paint + 1) % 10, 0.07, 0.24, 0.85, 5.3]];
    const out: { l: number; p: number; x: number; y: number; vy: number; f: 1 | -1; s: number; up: boolean }[] = [];
    this.fx.rich = 0.8; const held = ['stapler', 'soda', 'rocket', 'bijli'] as const;
    crew.forEach(([l, p, fx, fy, z, ph], i) => { const x = w * fx + Math.sin(t * 0.8 + ph) * 22 * S, y = h * fy + Math.sin(t * 1.4 + ph) * 26 * S, vy = Math.cos(t * 1.4 + ph) * 150, f: 1 | -1 = fx < 0.5 ? 1 : -1, s = S * z, up = vy < 90; if (up && Math.random() < dt * 46) this.fx.steam(x - f * 27 * s, y + 18 * s, -f * 20, 170, 7 * s); out[i] = { l, p, x, y, vy, f, s, up }; });
    this.fx.step(dt, null); this.fx.draw(c, true, 0, 0, w, h);
    out.forEach(({ l, p, x, y, vy, f, s, up }, i) => { c.save(); c.translate(x, y); c.scale(s, s); robot(c, sheet, { look: l, paint: p, face: f, aim: f > 0 ? -0.15 + Math.sin(t * 0.7 + i) * 0.2 : Math.PI + 0.15 + Math.sin(t * 0.7 + i) * 0.2, vx: Math.cos(t * 0.8 + i) * 90, vy, ground: false, walk: 0, go: up ? 1 : 0, t: t + i * 2, mood: i % 3 === 1 ? 'cross' : 'glad', blink: (t + i) % 3.7 > 3.58, held: held[i], tape: i === 1 ? 'spring' : null }); c.restore(); });
    this.name(c, logo.x, logo.y, logo.s, t);
  }
  /** the name of the game, cut out of coloured paper */
  name(c: C, x: number, y: number, s: number, t: number) {
    c.save(); c.translate(x, y); c.rotate(-0.045 + Math.sin(t * 1.1) * 0.008); const z = s * (1 + Math.sin(t * 2.2) * 0.006); c.scale(z, z);
    for (const [str, yy, size, col, tilt] of [['JUGAAD', -40, 104, '#ffd43b', 0], ['JETS', 52, 104, '#ff6b4a', 0.02]] as [string, number, number, string, number][]) { c.save(); c.translate(0, yy); c.rotate(tilt); c.save(); c.translate(0, 9); c.globalAlpha = 0.35; shout(c, str, size, '#1d1128', '#1d1128'); c.restore(); shout(c, str, size, col); c.restore(); }
    c.save(); c.translate(168, 58); c.rotate(0.1); shout(c, 'जुगाड़ जेट्स', 25, '#8be0d4'); c.restore(); c.restore();
  }
}
