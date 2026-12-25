import { settings } from './store';

/** All sounds are synthesised with WebAudio — no audio files are shipped. */
export type SfxName =
  | 'click' | 'move' | 'card' | 'deal' | 'flip' | 'win' | 'lose' | 'error'
  | 'dice' | 'capture' | 'pop' | 'chime' | 'tick' | 'bounce' | 'boom' | 'coin' | 'whoosh' | 'thud' | 'turn' | 'place' | 'siren'
  | 'shoot' | 'zap' | 'jump' | 'hurt' | 'power' | 'whistle' | 'kick' | 'cheer' | 'gun' | 'reload' | 'glass';

export const SFX_NAMES: SfxName[] = ['click', 'move', 'card', 'deal', 'flip', 'win', 'lose', 'error', 'dice', 'capture', 'pop', 'chime', 'tick', 'bounce', 'boom', 'coin', 'whoosh', 'thud', 'turn', 'place', 'siren', 'shoot', 'zap', 'jump', 'hurt', 'power', 'whistle', 'kick', 'cheer', 'gun', 'reload', 'glass'];

export interface Sfx {
  play(n: SfxName, vol?: number): void;
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function ac(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const C = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!C) return null;
    try {
      ctx = new C();
      master = ctx.createGain();
      master.connect(ctx.destination);
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function tone(c: AudioContext, freq: number, dur: number, type: OscillatorType, vol: number, at = 0, slide = 0) {
  const o = c.createOscillator();
  const g = c.createGain();
  const t = c.currentTime + at;
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(c: AudioContext, dur: number, vol: number, at = 0, hp = 1000) {
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const b = c.createBuffer(1, len, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = c.createBufferSource();
  s.buffer = b;
  const f = c.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = hp;
  const g = c.createGain();
  g.gain.value = vol;
  s.connect(f).connect(g).connect(master!);
  s.start(c.currentTime + at);
}

/** the shared audio context for games that make their own sounds and music (null without audio) */
export const audioContext = (): AudioContext | null => ac();

let lastAt: Record<string, number> = {};

export const sfx: Sfx = {
  play(n, vol = 1) {
    const st = settings.get();
    if (!st.sound) return;
    const now = performance.now();
    if (lastAt[n] && now - lastAt[n] < 35) return; // de-duplicate bursts
    lastAt[n] = now;
    const c = ac();
    if (!c || !master) return;
    master.gain.value = st.volume * vol;
    switch (n) {
      case 'click': tone(c, 880, 0.05, 'square', 0.08); break;
      case 'tick': tone(c, 1400, 0.03, 'square', 0.05); break;
      case 'move': tone(c, 520, 0.08, 'triangle', 0.25); tone(c, 780, 0.06, 'triangle', 0.12, 0.03); break;
      case 'turn': tone(c, 660, 0.09, 'sine', 0.18); break;
      case 'card': noise(c, 0.06, 0.35, 0, 2500); break;
      case 'deal': noise(c, 0.045, 0.3, 0, 3000); break;
      case 'flip': noise(c, 0.05, 0.25, 0, 1800); tone(c, 300, 0.04, 'sine', 0.08); break;
      case 'capture': tone(c, 300, 0.12, 'sawtooth', 0.14, 0, 0.5); noise(c, 0.08, 0.2, 0, 800); break;
      case 'dice': for (let i = 0; i < 5; i++) noise(c, 0.03, 0.35, i * 0.045, 1500 + i * 300); break;
      case 'pop': tone(c, 600, 0.09, 'sine', 0.3, 0, 2.2); break;
      case 'coin': tone(c, 988, 0.08, 'square', 0.12); tone(c, 1319, 0.2, 'square', 0.12, 0.07); break;
      case 'chime': [784, 988, 1175].forEach((f, i) => tone(c, f, 0.35, 'sine', 0.18, i * 0.06)); break;
      case 'win': [523, 659, 784, 1047].forEach((f, i) => tone(c, f, 0.28, 'triangle', 0.22, i * 0.11)); break;
      case 'lose': [392, 330, 262].forEach((f, i) => tone(c, f, 0.35, 'triangle', 0.2, i * 0.15)); break;
      case 'error': tone(c, 180, 0.15, 'square', 0.12); break;
      case 'bounce': tone(c, 420, 0.06, 'sine', 0.25, 0, 1.6); break;
      case 'boom': noise(c, 0.35, 0.6, 0, 120); tone(c, 90, 0.4, 'sine', 0.4, 0, 0.4); break;
      case 'whoosh': noise(c, 0.25, 0.2, 0, 600); break;
      case 'thud': tone(c, 120, 0.12, 'sine', 0.5, 0, 0.5); break;
      case 'place': noise(c, 0.025, 0.45, 0, 4200); tone(c, 210, 0.07, 'sine', 0.3, 0, 0.7); break;
      case 'siren': for (let i = 0; i < 6; i++) tone(c, i % 2 ? 960 : 720, 0.2, 'square', 0.07, i * 0.2); break;
      case 'shoot': tone(c, 760, 0.07, 'square', 0.07, 0, 0.35); noise(c, 0.04, 0.12, 0, 2600); break;
      case 'zap': tone(c, 1400, 0.14, 'sawtooth', 0.06, 0, 0.22); tone(c, 700, 0.1, 'sine', 0.1, 0.02, 0.5); break;
      case 'jump': tone(c, 260, 0.13, 'square', 0.06, 0, 2.4); break;
      case 'hurt': tone(c, 240, 0.2, 'sawtooth', 0.14, 0, 0.45); break;
      case 'power': [660, 880, 1100, 1320].forEach((f, i) => tone(c, f, 0.1, 'square', 0.07, i * 0.05)); break;
      case 'whistle': for (let i = 0; i < 9; i++) tone(c, i % 2 ? 2650 : 2850, 0.05, 'sine', 0.11, i * 0.045); break;
      case 'kick': noise(c, 0.05, 0.5, 0, 500); tone(c, 140, 0.08, 'sine', 0.35, 0, 0.6); break;
      case 'gun': noise(c, 0.16, 0.75, 0, 380); noise(c, 0.04, 0.55, 0, 3200); tone(c, 150, 0.11, 'square', 0.16, 0, 0.35); break;
      case 'reload': noise(c, 0.03, 0.45, 0, 2600); tone(c, 1200, 0.025, 'square', 0.05); noise(c, 0.045, 0.5, 0.12, 1700); tone(c, 700, 0.03, 'square', 0.06, 0.12); break;
      case 'glass': noise(c, 0.3, 0.32, 0, 4200); for (let i = 0; i < 7; i++) tone(c, 2400 + ((i * 977) % 2600), 0.14, 'sine', 0.045, i * 0.028); break;
      case 'cheer': for (let i = 0; i < 14; i++) noise(c, 0.35, 0.12, i * 0.07, 900 + (i % 4) * 400); [523, 659, 784].forEach((f, i) => tone(c, f, 0.4, 'triangle', 0.1, 0.2 + i * 0.12)); break;
    }
  },
};

/** a short beep at any pitch (the paragliding vario uses it) */
export function beep(freq: number, dur = 0.08, vol = 0.12) {
  const st = settings.get();
  if (!st.sound) return;
  const c = ac();
  if (!c || !master) return;
  master.gain.value = st.volume;
  tone(c, freq, dur, 'sine', vol);
}

/** a continuous engine note for racing games; set(rate) with rate 0..1.3 follows the speed */
export interface LoopSound { set(rate: number, vol?: number): void; stop(): void }
export function engineLoop(): LoopSound {
  const c = ac();
  if (!c) return { set() {}, stop() {} };
  const o1 = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
  o1.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0;
  o1.connect(f); o2.connect(f); f.connect(g).connect(c.destination);
  o1.start(); o2.start();
  let stopped = false;
  return {
    set(rate, vol = 1) {
      if (stopped) return;
      const st = settings.get(), t = c.currentTime, r = Math.max(0, rate);
      o1.frequency.setTargetAtTime(38 + r * 120, t, 0.06); o2.frequency.setTargetAtTime(19 + r * 61, t, 0.06);
      f.frequency.setTargetAtTime(260 + r * 1100, t, 0.06);
      g.gain.setTargetAtTime(st.sound ? st.volume * 0.045 * vol : 0, t, 0.1);
    },
    stop() { if (stopped) return; stopped = true; try { g.gain.setTargetAtTime(0, c.currentTime, 0.05); o1.stop(c.currentTime + 0.3); o2.stop(c.currentTime + 0.3); } catch { /* already stopped */ } },
  };
}
