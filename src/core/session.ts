import type { Action, GameMeta, Level, Result, SeatCfg, TurnGame } from './types';
import { runBot } from './bots';
import { settings } from './store';
import { sfx } from './audio';

export interface SessionInit {
  meta: GameMeta;
  game: TurnGame;
  players: number;
  seed: number;
  options: Record<string, any>;
  seats: SeatCfg[];
  state?: any;
}

export interface NetHook {
  /** called after every state change so the host can push fresh views to WiFi players */
  changed(s: Session): void;
  stop?(): void;
  /** the WiFi host, when this game is being hosted */
  host?: unknown;
}

/** Runs one turn-based game: validates actions, drives computer seats, keeps undo history. */
export class Session {
  meta: GameMeta;
  game: TurnGame;
  players: number;
  seed: number;
  options: Record<string, any>;
  seats: SeatCfg[];
  state: any;
  history: any[];
  result: Result | null = null;
  thinking = -1;
  last: { seat: number; a: Action } | null = null;
  net: NetHook | null = null;
  moves = 0;
  private subs = new Set<() => void>();
  private epoch = 0;
  private timer: any = null;
  private dead = false;

  constructor(i: SessionInit) {
    this.meta = i.meta;
    this.game = i.game;
    this.players = i.players;
    this.seed = i.seed;
    this.options = i.options;
    this.seats = i.seats;
    this.state = i.state ?? i.game.engine.setup({ players: i.players, seed: i.seed, options: i.options });
    this.history = [this.state];
    this.result = this.game.engine.result(this.state);
  }

  get engine() {
    return this.game.engine;
  }

  sub(f: () => void) {
    this.subs.add(f);
    return () => this.subs.delete(f);
  }

  private emit() {
    this.subs.forEach((f) => f());
    this.net?.changed(this);
  }

  acting(): number[] {
    return this.result ? [] : this.engine.toAct(this.state);
  }

  legal(seat: number): Action[] {
    if (this.result || seat < 0 || !this.acting().includes(seat)) return [];
    return this.engine.legal(this.state, seat);
  }

  view(seat: number) {
    return this.engine.view ? this.engine.view(this.state, seat) : this.state;
  }

  status(seat: number) {
    return this.engine.status ? this.engine.status(this.state, seat) : '';
  }

  humanSeats() {
    return this.seats.map((s, i) => (s.kind === 'human' ? i : -1)).filter((i) => i >= 0);
  }

  hasRemote() {
    return this.seats.some((s) => s.kind === 'remote');
  }

  start() {
    this.emit();
    this.schedule();
  }

  stop() {
    this.dead = true;
    clearTimeout(this.timer);
    this.epoch++;
    this.net?.stop?.();
  }

  /** a WiFi player left for good: let the computer take over their seat */
  replaceWithBot(seat: number) {
    this.seats[seat] = { kind: 'bot', name: this.seats[seat].name + ' (CPU)', level: 2 };
    this.emit();
    this.schedule();
  }

  act(seat: number, a: Action): boolean {
    if (this.dead || this.result || !this.acting().includes(seat)) return false;
    const key = JSON.stringify(a);
    const m = this.engine.legal(this.state, seat).find((x) => JSON.stringify(x) === key) ?? this.engine.valid?.(this.state, a, seat);
    if (!m) return false;
    this.state = this.engine.apply(this.state, m, seat);
    this.last = { seat, a: m };
    this.moves++;
    this.push();
    return true;
  }

  private push() {
    this.result = this.engine.result(this.state);
    // only computer players left at the table (everyone else cashed out or went broke): stop here
    const E = this.engine;
    if (!this.result && E.active && E.finish && this.seats.some((x) => x.kind !== 'bot' && x.kind !== 'open')) {
      const people = E.active(this.state).filter((i) => this.seats[i] && this.seats[i].kind !== 'bot' && this.seats[i].kind !== 'open');
      if (!people.length) { this.state = E.finish(this.state); this.result = E.result(this.state); }
    }
    this.history.push(this.state);
    if (this.history.length > 500) this.history.splice(0, this.history.length - 500);
    this.emit();
    this.schedule();
  }

  private schedule() {
    clearTimeout(this.timer);
    const ep = ++this.epoch;
    if (this.dead || this.result) return;
    const acting = this.engine.toAct(this.state);
    const speed = settings.get().botSpeed;
    if (!acting.length) {
      if (this.engine.advance) {
        const ms = (this.engine.pause?.(this.state) ?? 700) * (this.engine.steady ? 1 : Math.max(0.35, speed / 550));
        this.timer = setTimeout(() => {
          if (ep !== this.epoch || this.dead) return;
          this.state = this.engine.advance!(this.state);
          this.push();
        }, ms);
      }
      return;
    }
    const bot = acting.find((s) => this.seats[s]?.kind === 'bot' || this.seats[s]?.kind === 'open');
    if (bot == null) {
      // real-time games (Bingo, Tambola): move on by themselves if people do not act in time
      const wait = this.engine.timeout?.(this.state);
      if (wait != null && this.engine.expire) {
        this.timer = setTimeout(() => {
          if (ep !== this.epoch || this.dead) return;
          this.state = this.engine.expire!(this.state);
          this.push();
        }, wait);
      }
      return;
    }
    this.timer = setTimeout(async () => {
      if (ep !== this.epoch || this.dead) return;
      this.thinking = bot;
      this.subs.forEach((f) => f());
      let a: Action | null = null;
      try {
        a = await runBot(this.meta.id, this.game, this.state, bot, (this.seats[bot].level ?? 2) as Level);
      } catch (e) {
        console.error('bot failed', e);
      }
      if (ep !== this.epoch || this.dead) return;
      this.thinking = -1;
      if (!a || !this.act(bot, a)) {
        const L = this.engine.legal(this.state, bot);
        if (L.length) this.act(bot, L[Math.floor(Math.random() * L.length)]);
      }
    }, speed);
  }

  canUndo() {
    if (this.hasRemote()) return false;
    return this.undoIndex() >= 0;
  }

  private undoIndex() {
    for (let i = this.history.length - 2; i >= 0; i--) {
      const s = this.history[i];
      if (this.engine.result(s)) continue;
      if (this.engine.toAct(s).some((x) => this.seats[x]?.kind === 'human')) return i;
    }
    return -1;
  }

  undo() {
    const i = this.undoIndex();
    if (i < 0) return false;
    this.history.length = i + 1;
    this.state = this.history[i];
    this.result = null;
    this.thinking = -1;
    sfx.play('whoosh', 0.5);
    this.emit();
    this.schedule();
    return true;
  }

  async hint(seat: number): Promise<Action | null> {
    if (!this.acting().includes(seat)) return null;
    try {
      return await runBot(this.meta.id, this.game, this.state, seat, 3);
    } catch {
      return null;
    }
  }

  save() {
    return { id: this.meta.id, players: this.players, seed: this.seed, options: this.options, seats: this.seats, state: this.state, at: Date.now() };
  }
}
