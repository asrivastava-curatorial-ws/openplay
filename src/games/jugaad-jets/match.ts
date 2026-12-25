/** Jugaad Jets — runs a match on a canvas: steps the engine (or a WiFi guest's copy), reads the
 *  controls, and passes what happens on to the picture and the speakers. */
import { REST, TICK, handOf, step, type Ev, type Game, type Input } from './engine';
import './bots';
import { Controls } from './controls';
import { lessonText, teach } from './lesson';
import type { Guest, HostNet } from './net';
import { Sound } from './sound';
import { View } from './view';

export interface Setup { canvas: HTMLCanvasElement; sound: Sound; host?: HostNet | null; guest?: Guest | null; assist: number; shake: boolean; onPause(): void; onOver(): void }

export class Match {
  view: View; ctl: Controls; g: Game | null = null; me = 0; paused = false; ready = 0; private acc = 0; private lag = 0; private overT = -1; private told = false; private heard = false;
  constructor(public o: Setup) { this.view = new View(o.canvas); this.view.calm = !o.shake; this.ctl = new Controls(o.canvas, () => { if (this.g && this.ready >= 1 && !this.told) o.onPause(); }); this.ctl.assist = o.assist; }
  resize(w: number, h: number, dpr: number, safe: [number, number, number, number]) { this.view.resize(w, h, dpr); this.view.safe = safe; this.ctl.size = [w, h]; this.ctl.safe = safe; if (this.g) this.view.paint(this.g); }
  start(g: Game, me: number) { this.g = g; this.me = me; this.paused = false; this.ready = 0; this.acc = 0; this.overT = -1; this.told = false; this.heard = false; this.ctl.clear(); this.ctl.live = false; this.view.open(g, me); }
  stop() { this.g = null; this.ctl.live = false; this.o.sound.hush(); }
  dispose() { this.stop(); this.ctl.dispose(); }
  /** network play does not stop for anybody */
  get still() { return this.paused && !this.o.host?.people.length && !this.o.guest; }

  private input(): Input {
    const g = this.g!, r = g.crew[this.me]; if (!r) return REST; if (this.paused) { this.ctl.clear(); return { ...REST, aim: r.aim }; }
    const [hx, hy] = handOf(r); return this.ctl.read(g, r, this.view.toScreen(hx, hy), this.view.reach());
  }
  /** one picture; returns false until everything is painted */
  frame(dt: number): boolean {
    const g = this.g; if (!g) return false;
    const { host, guest, sound } = this.o;
    if (this.ready < 1) {
      this.ready = this.view.prepare(30); if (guest) guest.tick({ ...REST }); if (host) { host.before(g); }
      if (this.ready < 1) return false; this.ctl.live = true; sound.tune(g.w.def.id); if (host?.people.length && !this.heard) this.heard = true;
    }
    if (this.view.busy) this.view.prepare(12);
    const evs: Ev[] = [];
    if (this.still) this.acc = 0;
    else {
      const slow = this.overT >= 0 && this.overT < 1 && !host?.people.length && !guest ? 0.35 : 1; this.acc += Math.min(0.1, dt) * slow;
      for (let n = 0; this.acc >= TICK && n < 7; n++) {
        this.acc -= TICK; this.view.snap(g); const inp = this.input();
        if (guest) { guest.tick(inp); }
        else {
          g.ev = []; host?.before(g); const r = g.crew[this.me]; if (r) r.inp = inp; step(g);
          if (g.lesson && r) { const done = teach(g, r, g.ev.slice(), TICK); if (done && this.overT < 0) this.overT = 0; }
          host?.after(g); for (const e of g.ev) evs.push(e);
        }
      }
      if (this.acc > TICK * 2) this.acc = 0;
    }
    if (guest) { evs.push(...guest.evs); guest.evs = []; const [x, y] = guest.offset(); this.view.nudge = { o: g.crew[this.me] ?? null, x, y }; }
    if (evs.length) { this.view.events(g, evs, this.me); sound.events(evs, g, this.me, this.view.cam.x, this.view.cam.y); }
    sound.hum(g, this.me, this.view.cam.x, this.view.cam.y, this.still);
    this.view.frame(g, Math.min(0.05, dt), Math.min(1, this.acc / TICK), { me: this.me, ctl: this.ctl, paused: this.paused, note: this.note(g) });
    if (g.phase === 'over' && this.overT < 0) { this.overT = 0; host?.table(g); }
    if (this.overT >= 0 && !this.told) { this.overT += dt; if (this.overT > (g.lesson ? 0.2 : 2.7)) { this.told = true; this.ctl.live = false; this.ctl.clear(); this.o.onOver(); } }
    this.lag = dt;
    return true;
  }
  private note(g: Game) { if (g.lesson) return lessonText(g, this.ctl.device); if (this.o.guest && this.o.guest.quiet > 1.6) return 'Waiting for the host…'; return ''; }
  get frameTime() { return this.lag; }
}
