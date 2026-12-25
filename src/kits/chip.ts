/** Small synthesiser for arcade games: single notes, noises and looping tunes written as text. */
import { audioContext } from '../core/audio';
import { settings } from '../core/store';

let bus: GainNode | null = null, hiss: AudioBuffer | null = null;
function out(): [AudioContext, GainNode] | null {
  const st = settings.get(); if (!st.sound) return null; const c = audioContext(); if (!c) return null;
  if (!bus || bus.context !== c) { bus = c.createGain(); bus.connect(c.destination); }
  bus.gain.value = st.volume; return [c, bus];
}
export interface Note { type?: OscillatorType; vol?: number; /** pitch at the end, as a factor */ slide?: number; at?: number; to?: GainNode }
export function blip(freq: number, dur = 0.08, o: Note = {}) {
  const q = out(); if (!q) return; const [c, b] = q, t = c.currentTime + (o.at ?? 0), s = c.createOscillator(), g = c.createGain(), v = o.vol ?? 0.1;
  s.type = o.type ?? 'square'; s.frequency.setValueAtTime(freq, t); if (o.slide) s.frequency.exponentialRampToValueAtTime(Math.max(20, freq * o.slide), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.setValueAtTime(v, t + dur * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(g).connect(o.to ?? b); s.start(t); s.stop(t + dur + 0.02);
}
/** filtered noise: low for thumps and explosions, high for scrapes and hisses */
export function hush(dur = 0.2, freq = 800, o: { vol?: number; at?: number; slide?: number; q?: number; type?: BiquadFilterType; to?: GainNode } = {}) {
  const q = out(); if (!q) return; const [c, b] = q, t = c.currentTime + (o.at ?? 0);
  if (!hiss || hiss.sampleRate !== c.sampleRate) { hiss = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = hiss; s.loop = true; f.type = o.type ?? 'lowpass'; f.frequency.setValueAtTime(freq, t); if (o.slide) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * o.slide), t + dur); f.Q.value = o.q ?? 0.8;
  g.gain.setValueAtTime(o.vol ?? 0.3, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(g).connect(o.to ?? b); s.start(t, Math.random() * 0.9); s.stop(t + dur + 0.02);
}
export const run = (fs: number[], step = 0.07, o: Note = {}) => fs.forEach((f, i) => f && blip(f, step * 1.3, { ...o, at: (o.at ?? 0) + i * step }));

/** A tune: voices written as notes with spaces ("c4 . e4 -": a dot rests, a dash holds), all the same
 *  length or repeating at their own length. Drums: k kick, s snare, h hat. */
export interface Song { bpm: number; voices: { notes: string; type?: OscillatorType; vol?: number; len?: number }[]; drums?: string }
const SEMI: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
export const pitch = (n: string) => { const m = /^([a-g])([#b]?)(\d)$/.exec(n); return m ? 440 * 2 ** ((SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (+m[3] - 4) * 12 - 9) / 12) : 0; };
export class Tune {
  private id: any = 0; private g: GainNode | null = null; private song: Song | null = null; vol = 0.5;
  play(s: Song | null) {
    if (s === this.song) return; this.stop(); if (!s) return; this.song = s;
    const v = s.voices.map((q) => ({ ...q, n: q.notes.trim().split(/\s+/) })), d = (s.drums ?? '').replace(/\s/g, ''), len = 60 / s.bpm / 4; let k = 0, next = 0;
    const tick = () => {
      const c = audioContext(); if (!c || !settings.get().sound || (typeof document !== 'undefined' && document.hidden)) { next = 0; return; }
      if (!this.g || this.g.context !== c) { this.g = c.createGain(); this.g.connect(c.destination); } this.g.gain.setTargetAtTime(settings.get().volume * this.vol, c.currentTime, 0.1);
      if (!next || next < c.currentTime) next = c.currentTime + 0.06;
      while (next < c.currentTime + 0.28) {
        const at = next - c.currentTime, to = this.g;
        for (const q of v) { const n = q.n[k % q.n.length]; if (n === '.' || n === '-') continue; let h = 1; while (q.n[(k + h) % q.n.length] === '-' && h < 16) h++; const f = pitch(n); if (f) blip(f, len * h * (q.len ?? 0.92), { type: q.type ?? 'square', vol: q.vol ?? 0.05, at, to }); }
        if (d) { const x = d[k % d.length]; if (x === 'k') blip(120, 0.12, { type: 'sine', vol: 0.32, slide: 0.35, at, to }); if (x === 's') hush(0.1, 1800, { vol: 0.12, at, type: 'highpass', to }); if (x === 'h') hush(0.035, 6000, { vol: 0.05, at, type: 'highpass', to }); }
        k++; next += len;
      }
    };
    tick(); this.id = setInterval(tick, 90);
  }
  stop() { clearInterval(this.id); this.id = 0; this.song = null; if (this.g) { try { this.g.gain.cancelScheduledValues(0); this.g.gain.setTargetAtTime(0, this.g.context.currentTime, 0.05); const g = this.g; setTimeout(() => g.disconnect(), 400); } catch { /* gone */ } this.g = null; } }
}
