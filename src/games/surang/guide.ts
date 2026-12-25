/** Plays a level by itself. With the guards asleep it follows the solver's way through the level (the
 *  "Show me" button); awake, it also digs traps and dodges, which the tests use to see that a level is fair. */
import { T, canDig, holeAt, type Game, type Input, type Level } from './engine';
import { solve } from './solve';

export class Guide {
  private way = ''; private n = 0; private at: [number, number] | null = null; private dig = 0;
  ok: boolean;
  constructor(lv: Level) { const p = solve(lv); this.ok = p.ok; if (p.ok) this.way = p.route!; }
  /** share of the way done */
  get done() { return this.way ? this.n / this.way.length : 1; }
  input(g: Game): Input {
    const h = g.heroes[0]; this.at ??= [Math.round(h.x / T), Math.round(h.y / T)];
    if (h.st === 'dig') return {};
    for (;;) {
      const [x, y] = this.at, here = h.x === x * T && h.y === y * T;
      // on the way to the next tile; while falling it is enough to have passed it
      if (!here && !(h.st === 'fall' && Math.round(h.x / T) === x && h.y >= y * T)) return this.to(h.x, h.y, x, y);
      if (this.n >= this.way.length) return { up: true };
      const m = this.way[this.n];
      if (m === 'L' || m === 'R') {
        if (!here) return {};
        const s = m === 'L' ? -1 : 1;
        if (this.dig) { this.dig = 0; this.n++; continue; }
        if (canDig(g, h, s)) { this.dig = 1; return s < 0 ? { digL: true } : { digR: true }; }
        return {};   // an old hole there is still filling up
      }
      if (m === 'o') { const q = g.lv.gates.findIndex(([a, b]) => a === x && b === y); this.at = g.lv.gates[q ^ 1]; this.n++; return { up: true }; }
      const nx = x + (m === 'l' ? -1 : m === 'r' ? 1 : 0), ny = y + (m === 'u' ? -1 : m === 'd' ? 1 : 0);
      // a hole that should have filled up by now: wait for it
      let k = 1; while (this.way[this.n + k] === 'd') k++;
      if (nx !== x && holeAt(g, nx, ny + k)) return {};
      this.at = [nx, ny]; this.n++;
    }
  }
  private to(hx: number, hy: number, x: number, y: number): Input { const dx = x * T - hx, dy = y * T - hy; if (dy < 0) return { up: true }; if (dx < 0) return { left: true }; if (dx > 0) return { right: true }; if (dy > 0) return { down: true }; return {}; }
}
export const asleep = (lv: Level): Level => ({ ...lv, guards: [] });
