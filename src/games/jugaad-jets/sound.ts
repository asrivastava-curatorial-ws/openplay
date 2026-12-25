/** Jugaad Jets — every sound is made here from oscillators and noise, and so is the music: a hand-drum
 *  cycle of eight, a drone, small cymbals and a plucked tune that is composed as it goes, in a
 *  different scale for each arena. */
import { audioContext } from '../../core/audio';
import { settings } from '../../core/store';
import type { LauncherK } from './data';
import type { Ev, Game } from './engine';

type Pan = { v: number; p: number };
const R = Math.random;

class Synth {
  c: AudioContext; out: GainNode; private white: AudioBuffer;
  constructor(c: AudioContext, vol: number) {
    this.c = c; this.out = c.createGain(); this.out.gain.value = vol;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 5; this.out.connect(lim).connect(c.destination);
    this.white = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = this.white.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1;
  }
  private to(at: Pan): AudioNode { if (Math.abs(at.p) < 0.03 || !this.c.createStereoPanner) return this.out; const p = this.c.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, at.p)); p.connect(this.out); return p; }
  /** a pitched sound that slides from f0 to f1 */
  tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, at: Pan = { v: 1, p: 0 }, when = 0, attack = 0.004) {
    if (vol * at.v < 0.002) return; const { c } = this, t = Math.max(c.currentTime, when || c.currentTime), o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(Math.max(20, f0), t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * at.v, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(this.to(at)); o.start(t); o.stop(t + dur + 0.03);
  }
  /** filtered noise that slides from f0 to f1 */
  hiss(kind: BiquadFilterType, f0: number, f1: number, q: number, dur: number, vol: number, at: Pan = { v: 1, p: 0 }, when = 0, attack = 0.003) {
    if (vol * at.v < 0.002) return; const { c } = this, t = Math.max(c.currentTime, when || c.currentTime), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.white; s.loop = true; s.playbackRate.value = 0.8 + R() * 0.4; f.type = kind; f.Q.value = q; f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * at.v, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(g).connect(this.to(at)); s.start(t, R() * 0.5); s.stop(t + dur + 0.03);
  }
  /** an endless hiss with its own volume and filter */
  loop(f0: number, q: number): { set(vol: number, f: number): void; stop(): void } {
    const { c } = this, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.white; s.loop = true; f.type = 'bandpass'; f.frequency.value = f0; f.Q.value = q; g.gain.value = 0; s.connect(f).connect(g).connect(this.out); s.start();
    return { set: (v, k) => { g.gain.setTargetAtTime(v, c.currentTime, 0.035); f.frequency.setTargetAtTime(k, c.currentTime, 0.06); }, stop: () => { try { g.gain.setTargetAtTime(0, c.currentTime, 0.03); s.stop(c.currentTime + 0.2); } catch { /* already stopped */ } } };
  }
}

const SHOTS: Record<LauncherK, (s: Synth, a: Pan) => void> = {
  goti: (s, a) => { s.tone('sine', 640, 210, 0.09, 0.32, a); s.hiss('highpass', 2600, 2600, 0.7, 0.03, 0.16, a); },
  nutbolt: (s, a) => { s.tone('square', 760 + R() * 160, 260, 0.045, 0.09, a); s.hiss('bandpass', 3100, 1700, 1.2, 0.05, 0.3, a); },
  soda: (s, a) => { s.tone('sine', 190, 48, 0.24, 0.6, a); s.hiss('lowpass', 2600, 420, 0.8, 0.2, 0.62, a); s.hiss('highpass', 5200, 7000, 0.7, 0.34, 0.1, a); },
  stapler: (s, a) => { s.hiss('bandpass', 1900, 1500, 2.2, 0.035, 0.52, a); s.tone('square', 260, 100, 0.05, 0.15, a); },
  pichkari: (s, a) => { s.hiss('bandpass', 4200, 520, 1.4, 0.24, 0.62, a); s.tone('sine', 1300, 120, 0.2, 0.32, a); s.tone('triangle', 96, 52, 0.18, 0.4, a); },
  rocket: (s, a) => { s.hiss('bandpass', 380, 1700, 1, 0.55, 0.4, a, 0, 0.03); s.tone('sine', 130, 60, 0.18, 0.4, a); },
  chakri: (s, a) => { s.tone('sawtooth', 320, 1150, 0.2, 0.09, a); s.hiss('bandpass', 2300, 4200, 2, 0.22, 0.2, a); },
  bijli: (s, a) => { s.tone('sawtooth', 90 + R() * 70, 150, 0.07, 0.1, a); s.hiss('highpass', 3600, 5200, 1, 0.06, 0.18, a); },
  mirchi: (s, a) => s.hiss('lowpass', 900, 520, 0.8, 0.13, 0.2, a, 0, 0.02),
  charkha: (s, a) => { s.tone('triangle', 230, 110, 0.05, 0.22, a); s.hiss('bandpass', 2300, 1500, 1.4, 0.04, 0.26, a); },
};
const clang = (s: Synth, f: number, dur: number, v: number, a: Pan) => { for (const [m, k] of [[1, 1], [2.76, 0.6], [5.4, 0.35]]) s.tone('sine', f * m, f * m * 0.985, dur / Math.sqrt(m), v * k, a); };
const blast = (s: Synth, k: number, a: Pan) => { s.hiss('lowpass', 1500 * (1.3 - k * 0.4), 90, 0.6, 0.28 + k * 0.62, 0.55 + k * 0.4, a); s.tone('sine', 145, 32, 0.24 + k * 0.4, 0.5 + k * 0.35, a); s.hiss('highpass', 2600, 1300, 0.7, 0.08, 0.26, a); };
const run = (s: Synth, notes: number[], gap: number, type: OscillatorType, v: number, dur = 0.16) => notes.forEach((f, i) => { const t = s.c.currentTime + i * gap; s.tone(type, f, f, dur, v, undefined, t); s.tone('sine', f * 2, f * 2, dur * 0.6, v * 0.35, undefined, t); });

// ------------------------------------------------------------------ music
interface Tune { root: number; scale: number[]; bpm: number }
const TUNES: Record<string, Tune> = {
  title: { root: 146.8, scale: [0, 2, 4, 7, 9], bpm: 96 }, chhat: { root: 146.8, scale: [0, 2, 4, 5, 7, 9, 10], bpm: 112 }, baoli: { root: 130.8, scale: [0, 2, 3, 5, 7, 9, 10], bpm: 100 }, kabaad: { root: 123.5, scale: [0, 1, 4, 5, 7, 8, 10], bpm: 118 }, chai: { root: 164.8, scale: [0, 2, 4, 7, 9], bpm: 106 }, junction: { root: 138.6, scale: [0, 2, 3, 5, 7, 8, 10], bpm: 122 }, jantar: { root: 146.8, scale: [0, 1, 3, 5, 7, 8, 10], bpm: 98 },
};
class Music {
  private timer: any = 0; private next = 0; private step = 0; private motif: (number | null)[][] = []; private drone: { stop(): void } | null = null; energy = 0.5;
  constructor(private s: Synth, private t: Tune) {
    this.next = s.c.currentTime + 0.1; this.compose(); this.hum(); this.timer = setInterval(() => this.fill(), 60);
  }
  stop() { clearInterval(this.timer); this.drone?.stop(); }
  /** four short phrases: a question, its answer, a turn and a return */
  private compose() {
    const n = this.t.scale.length, line = (from: number): (number | null)[] => { let d = from; return Array.from({ length: 16 }, (_, i) => { const on = i % 4 === 0 ? 0.92 : i % 2 === 0 ? 0.62 : 0.2; if (R() > on) return null; d += Math.floor(R() * 5) - 2; d = Math.max(-2, Math.min(n + 4, d)); return d; }); }, a = line(2), b = a.map((v, i) => (i < 10 ? v : v === null ? null : Math.max(0, v - 2))); b[14] = 0; b[15] = null;
    this.motif = [a, b, a.map((v) => (v === null ? null : v + 2)), b];
  }
  private hz(d: number) { const { scale, root } = this.t, n = scale.length, o = Math.floor(d / n); return root * 2 * Math.pow(2, o + scale[((d % n) + n) % n] / 12); }
  private hum() {
    const { c } = this.s, g = c.createGain(), f = c.createBiquadFilter(), lfo = c.createOscillator(), lg = c.createGain(), os = [1, 1.004, 1.5, 0.5].map((m) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = this.t.root * m; o.connect(f); o.start(); return o; });
    f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 3; lfo.frequency.value = 0.23; lg.gain.value = 190; lfo.connect(lg).connect(f.frequency); lfo.start(); g.gain.value = 0; g.gain.setTargetAtTime(0.03, c.currentTime, 0.8); f.connect(g).connect(this.s.out);
    this.drone = { stop: () => { g.gain.setTargetAtTime(0, c.currentTime, 0.2); for (const o of [...os, lfo]) try { o.stop(c.currentTime + 1); } catch { /* already stopped */ } } };
  }
  /** schedule sixteenths a little ahead of time */
  private fill() {
    const { s } = this, { c } = s; if (c.state !== 'running') { this.next = c.currentTime + 0.1; return; } if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05;
    const len = 60 / this.t.bpm / 4, E = this.energy;
    while (this.next < c.currentTime + 0.22) {
      const i = this.step % 16, bar = Math.floor(this.step / 16), t = this.next + (i % 2 ? len * 0.12 : 0);
      // keherwa: DHA ge na ti | NA ka DHI na
      const dha = (v: number) => { s.tone('sine', 122, 62, 0.26, 0.42 * v, undefined, t); s.tone('triangle', 392, 370, 0.09, 0.13 * v, undefined, t); s.hiss('bandpass', 1700, 1200, 1.5, 0.03, 0.17 * v, undefined, t); }, na = (v: number) => { s.tone('triangle', 415, 408, 0.1, 0.16 * v, undefined, t); s.tone('sine', 830, 820, 0.06, 0.06 * v, undefined, t); }, ge = (v: number) => s.tone('sine', 74, 112, 0.2, 0.34 * v, undefined, t, 0.012), ka = (v: number) => s.hiss('bandpass', 950, 700, 2, 0.035, 0.3 * v, undefined, t);
      if (i === 0) dha(1); else if (i === 2) ge(0.75); else if (i === 4) na(0.9); else if (i === 6) ka(0.6); else if (i === 8) na(1); else if (i === 10) ka(0.7); else if (i === 12) dha(0.8); else if (i === 14) na(0.8); else if (E > 0.55 && R() < 0.4) (R() < 0.5 ? na : ka)(0.4);
      if (E > 0.4 && i % 4 === 2) { s.hiss('highpass', 7200, 7200, 0.8, 0.07, 0.07, undefined, t); s.tone('sine', 4180, 4170, 0.12, 0.018, undefined, t); } if (E > 0.75 && i % 8 === 4) s.hiss('lowpass', 700, 300, 1, 0.09, 0.26, undefined, t);
      const phrase = this.motif[bar % 4], d = phrase[i], rest = Math.floor(bar / 4) % 4 === 3 && E < 0.6;
      if (d !== null && !rest) { const f = this.hz(d), v = i % 4 === 0 ? 0.105 : 0.075; s.tone('triangle', f, f, 0.34, v, { v: 1, p: -0.2 }, t); s.tone('sawtooth', f, f, 0.1, v * 0.22, { v: 1, p: -0.2 }, t); s.tone('sine', f * 2, f * 2, 0.17, v * 0.32, { v: 1, p: -0.2 }, t); }
      if (E > 0.5 && i === 0 && bar % 2 === 0) { const f = this.hz(phrase[0] ?? 0) / 2; s.tone('triangle', f, f, len * 7, 0.11, undefined, t, 0.02); }
      if (i === 15 && bar % 16 === 15) this.compose();
      this.step++; this.next += len;
    }
  }
}

export class Sound {
  private s: Synth | null = null; private ms: Synth | null = null; private music: Music | null = null; private jets: ReturnType<Synth['loop']>[] = []; private last: Record<string, number> = {}; private want = ''; private busy = 0;
  volume = 1; musicOn = true; musicVol = 0.6;
  private get on() { return settings.get().sound; }
  private ready(): Synth | null { if (!this.on) return null; if (this.s) return this.s; const c = audioContext(); if (!c) return null; this.s = new Synth(c, 1); this.ms = new Synth(c, 1); this.level(); return this.s; }
  level() { const v = settings.get().volume; if (this.s) this.s.out.gain.value = v * 0.8 * this.volume; if (this.ms) this.ms.out.gain.value = this.on && this.musicOn ? v * 0.85 * this.musicVol : 0; }
  tune(id: string) { this.want = id; this.music?.stop(); this.music = null; if (!id || !this.musicOn || !this.on) return; this.ready(); if (this.ms) this.music = new Music(this.ms, TUNES[id] ?? TUNES.title); }
  setMusic(on: boolean) { this.musicOn = on; this.level(); if (on && !this.music && this.want) this.tune(this.want); if (!on) { this.music?.stop(); this.music = null; } }
  stop() { this.music?.stop(); this.music = null; this.want = ''; this.hush(); }
  hush() { for (const j of this.jets) j.stop(); this.jets = []; }
  ui(k: 'tap' | 'start' | 'back' | 'tick') { const s = this.ready(); if (!s) return; this.level(); if (k === 'tap') { s.tone('triangle', 520, 700, 0.06, 0.16); s.hiss('bandpass', 2600, 2600, 2, 0.02, 0.16); } else if (k === 'tick') s.tone('triangle', 880, 880, 0.03, 0.1); else if (k === 'back') s.tone('triangle', 520, 330, 0.08, 0.15); else { s.hiss('bandpass', 900, 3000, 1, 0.4, 0.3, undefined, 0, 0.05); run(s, [392, 523, 659, 784], 0.07, 'triangle', 0.16); } }
  /** steam jets: yours and the loudest two others */
  hum(g: Game, me: number, x: number, y: number, paused: boolean) {
    const s = this.ready(); if (!s || !g.crew.length) return; this.level(); while (this.jets.length < 3) this.jets.push(s.loop(1500, 0.6));
    const near = g.crew.filter((r) => r.jet && r.dead <= 0 && r.id !== me).map((r) => Math.max(0, 1 - Math.hypot(r.x - x, r.y - y) / 800)).sort((a, b) => b - a), my = g.crew[me]; this.jets[0].set(!paused && my?.jet && my.dead <= 0 ? 0.085 : 0, 1350 + (my?.vy ?? 0) * -0.7); this.jets[1].set(paused ? 0 : (near[0] ?? 0) ** 2 * 0.06, 1750); this.jets[2].set(paused ? 0 : (near[1] ?? 0) ** 2 * 0.05, 1200);
    this.busy *= 0.996; if (this.music) this.music.energy = Math.min(1, 0.34 + this.busy * 0.1 + (g.phase === 'over' ? -0.2 : 0));
  }
  events(evs: Ev[], g: Game, me: number, x: number, y: number) {
    const s = this.ready(); if (!s) return; const now = performance.now(), at = (px: number, py: number): Pan => { const d = Math.hypot(px - x, py - y); return { v: Math.max(0, 1 - d / 1250) ** 1.5, p: (px - x) / 900 }; }, who = (id: number): Pan => { const r = g.crew[id]; return id === me ? { v: 1, p: 0 } : r ? at(r.x, r.y) : { v: 0.6, p: 0 }; }, few = (k: string, ms: number) => { if (now - (this.last[k] ?? -1e9) < ms) return false; this.last[k] = now; return true; };
    for (const e of evs) switch (e.k) {
      case 'fire': { const a = e.id === me ? { v: 0.95, p: 0 } : at(e.x, e.y); a.v *= e.id === me ? 1 : 0.7; if (few('f' + e.id, 24)) SHOTS[e.l](s, a); this.busy = Math.min(8, this.busy + 0.12); break; }
      case 'boom': { const a = at(e.x, e.y); if (e.what === 'smoke') s.hiss('lowpass', 900, 260, 0.7, 0.6, 0.4, a, 0, 0.05); else if (e.what === 'puff') blast(s, 0.35, a); else if (few('b' + (e.r > 80), 45)) blast(s, Math.min(1, e.r / 135), a); this.busy = Math.min(8, this.busy + e.r / 90); break; }
      case 'hit': { const a = at(e.x, e.y); if (e.what === 'metal') { if (few('m', 40)) clang(s, 620 + R() * 260, 0.1, 0.12, a); } else if (e.what === 'ping') { if (few('p', 60)) clang(s, 1250, 0.16, 0.09, a); } else if (few('w', 45)) s.hiss('bandpass', 1500 + R() * 900, 700, 1.5, 0.05, 0.16, a); break; }
      case 'hurt': if (e.id === me && few('h', 70)) { clang(s, 300 + R() * 60, 0.2, 0.24, { v: 1, p: 0 }); s.tone('sine', 150, 70, 0.12, 0.3); } else if (e.by === me && few('d', 50)) s.tone('triangle', e.head ? 1560 : 1100, e.head ? 1560 : 1100, 0.045, 0.12); break;
      case 'ko': { const a = who(e.id); a.v = Math.max(a.v, e.by === me ? 0.8 : 0); s.hiss('bandpass', 2600, 500, 0.8, 0.5, 0.55, a); for (let i = 0; i < 6; i++) clang(s, 260 + R() * 900, 0.24, 0.1 * a.v, { v: 1, p: a.p }); s.tone('sine', 1500, 240, 0.7, 0.1, a); if (e.by === me && e.id !== me) run(s, [659, 988], 0.07, 'triangle', 0.16, 0.18); if (e.id === me) run(s, [392, 330, 262], 0.12, 'triangle', 0.16, 0.24); this.busy = Math.min(8, this.busy + 1.6); break; }
      case 'medal': if (e.id === me) { run(s, [523, 659, 784, 1047], 0.06, 'square', 0.05, 0.14); for (let i = 0; i < 4; i++) s.tone('sine', 130, 70, 0.12, 0.3, undefined, s.c.currentTime + i * 0.06); } break;
      case 'bat': s.hiss('bandpass', 700, 2100, 1.2, 0.15, 0.26, who(e.id), 0, 0.03); break;
      case 'whack': { const a = at(e.x, e.y); s.tone('sine', 420, 150, 0.08, 0.5, a); s.hiss('bandpass', 1300, 900, 1.6, 0.04, 0.5, a); clang(s, 480, 0.14, 0.14, a); break; }
      case 'six': { const a = at(e.x, e.y); s.tone('triangle', 520, 260, 0.07, 0.5, a); s.hiss('bandpass', 1900, 1500, 2, 0.035, 0.6, a); s.tone('sine', 700, 1900, 0.34, 0.1, a); break; }
      case 'bounce': if (few('o', 40)) s.tone('sine', 900 + R() * 300, 600, 0.04, 0.12, at(e.x, e.y)); break;
      case 'toss': s.hiss('bandpass', 500, 1300, 1.2, 0.12, 0.16, who(e.id)); break;
      case 'dash': { const a = at(e.x, e.y); s.tone('sine', 2250, 2650, 0.2, 0.13, a); s.tone('sine', 2820, 3240, 0.2, 0.08, a); s.hiss('bandpass', 1500, 3000, 0.9, 0.26, 0.34, a); break; }
      case 'land': if (e.v > 300) s.tone('sine', 120, 58, 0.09, Math.min(0.5, e.v / 1300), who(e.id)); break;
      case 'splash': { const a = at(e.x, e.y); s.hiss('lowpass', 2400, 420, 0.7, 0.34, 0.5, a); s.tone('sine', 260, 90, 0.16, 0.24, a); break; }
      case 'reload': { const a = who(e.id); if (a.v < 0.35) break; s.hiss('bandpass', 2100, 2100, 3, 0.03, 0.4, a); s.hiss('bandpass', 1300, 1300, 3, 0.04, 0.4, a, s.c.currentTime + 0.14); break; }
      case 'empty': if (e.id === me) s.tone('square', 210, 180, 0.03, 0.12); break;
      case 'swap': if (e.id === me) { s.hiss('bandpass', 1100, 2500, 2, 0.08, 0.26); s.tone('triangle', 420, 640, 0.05, 0.12); } break;
      case 'pick': { const a = who(e.id); if (e.id !== me) a.v *= 0.5; const k = e.item.t === 'oil' ? [523, 659, 784] : e.item.t === 'launcher' ? [392, 587, 784] : [587, 880]; k.forEach((f, i) => s.tone('triangle', f, f, 0.12, 0.17, a, s.c.currentTime + i * 0.055)); break; }
      case 'crate': if (e.sky) run(s, [784, 988, 1175, 988], 0.09, 'sine', 0.09, 0.3); break;
      case 'spawn': { const a = who(e.id); s.hiss('bandpass', 500, 2400, 1, 0.34, 0.24, a, 0, 0.08); s.tone('triangle', 330, 660, 0.2, 0.14, a); break; }
      case 'gong': { const a = at(e.x, e.y); a.v = 0.35 + a.v * 0.65; for (const [m, v, d] of [[1, 0.5, 3.4], [2.08, 0.3, 2.4], [2.92, 0.22, 1.8], [4.2, 0.12, 1.2], [5.7, 0.07, 0.8]]) s.tone('sine', 98 * m, 96.5 * m, d, v, a); s.hiss('bandpass', 1500, 400, 0.8, 0.5, 0.2, a); break; }
      case 'bell': for (let i = 0; i < 8; i++) clang(s, i % 2 ? 1180 : 990, 0.34, 0.12, { v: 1, p: 0 }), 0; s.tone('sine', 990, 985, 0.5, 0.1); for (let i = 1; i < 6; i++) s.tone('sine', i % 2 ? 1180 : 990, i % 2 ? 1178 : 988, 0.34, 0.12, undefined, s.c.currentTime + i * 0.24); break;
      case 'train': for (const f of [311, 370, 466]) { s.tone('sawtooth', f, f * 0.995, 0.9, 0.07, undefined, 0, 0.06); s.tone('sawtooth', f, f * 0.98, 1.4, 0.07, undefined, s.c.currentTime + 1.05, 0.06); } s.hiss('lowpass', 210, 170, 0.8, 4.4, 0.8, undefined, 0, 0.5); for (let i = 0; i < 22; i++) s.tone('sine', 88, 52, 0.1, 0.34, undefined, s.c.currentTime + 0.3 + i * 0.17 + (i % 2) * 0.05); break;
      case 'kite': if (e.what === 'grab') run(s, e.id === me ? [523, 659, 784, 1047, 1319] : [523, 659, 523], 0.07, 'triangle', 0.13); else if (e.what === 'drop') run(s, [784, 587], 0.09, 'triangle', 0.12); break;
      case 'fountain': s.hiss('highpass', 2600, 4200, 0.7, 1.5, 0.26, at(e.x, e.y), 0, 0.1); break;
      case 'wave': if (e.what === 'start') { for (const f of [147, 220, 294]) s.tone('sawtooth', f, f, 0.8, 0.07, undefined, 0, 0.05); for (let i = 0; i < 8; i++) s.tone('sine', 125, 62, 0.16, 0.4, undefined, s.c.currentTime + i * 0.11); } else run(s, [392, 494, 587, 784, 988], 0.09, 'triangle', 0.15, 0.3); break;
      case 'beast': { const a = at(e.x, e.y); if (e.what === 'out' && few('x', 40)) { s.hiss('bandpass', 2300, 700, 1, 0.2, 0.3, a); clang(s, 420 + R() * 500, 0.18, 0.14, a); if (e.b === 'haathi') blast(s, 1, { v: 1, p: 0 }); } else if (e.b === 'haathi') { const t = s.c.currentTime; for (const [f0, f1, d, w] of [[210, 430, 0.26, 0], [430, 330, 0.5, 0.26]]) for (const m of [1, 1.51]) s.tone('sawtooth', f0 * m, f1 * m, d + 0.05, e.what === 'in' ? 0.11 : 0.04, undefined, t + w, 0.03); } break; }
      case 'lesson': run(s, [523, 659, 784], 0.07, 'triangle', 0.16); break;
      case 'go': s.tone('sine', 2250, 2300, 0.34, 0.12); s.tone('sine', 2830, 2890, 0.34, 0.08); for (let i = 0; i < 5; i++) s.tone('sine', 130, 62, 0.18, 0.44, undefined, s.c.currentTime + i * 0.09); break;
      case 'over': for (let i = 0; i < 3; i++) { s.tone('sine', 2250, 2300, 0.2 + (i === 2 ? 0.4 : 0), 0.12, undefined, s.c.currentTime + i * 0.28); s.tone('sine', 2830, 2890, 0.2 + (i === 2 ? 0.4 : 0), 0.08, undefined, s.c.currentTime + i * 0.28); } break;
      default: break;
    }
  }
}
