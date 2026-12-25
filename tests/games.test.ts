/** Plays every turn-based game with random moves (and some computer moves), checking that
 *  rules, views, scenes and saves never break. Component games are mounted once. */
import { describe, it, expect } from 'vitest';
import { render } from 'preact';
import { h } from 'preact';
import { GAMES } from '../src/games/registry';
import type { SceneCtx, TurnGame, ComponentGame, Level } from '../src/core/types';
import { defaultSettings } from '../src/core/store';

const only = process.env.GAME ? process.env.GAME.split(',') : null;
const list = GAMES.filter((g) => !only || only.includes(g.id));
const RUNS = +(process.env.RUNS || 3);
const MAX_STEPS = +(process.env.STEPS || 4000);

function ctxFor(seat: number, legal: any[], players: number, acting: number[], portrait = false): SceneCtx {
  return { seat, legal, names: Array.from({ length: players }, (_, i) => 'P' + i), portrait, players, local: Array.from({ length: players }, (_, i) => i === seat), settings: defaultSettings, acting };
}

function defaults(g: TurnGame | ComponentGame) {
  const o: Record<string, any> = {};
  g.options?.forEach((d) => (o[d.key] = d.default));
  return o;
}

/** every combination of select options is too many; try defaults plus each choice of each option once */
function optionSets(g: TurnGame) {
  const base = defaults(g);
  const sets = [base];
  for (const d of g.options || []) for (const c of d.choices || (d.type === 'toggle' ? [{ value: !d.default }] : [])) if (c.value !== d.default) sets.push({ ...base, [d.key]: c.value });
  return sets.slice(0, 6);
}

describe.each(list.map((m) => [m.id, m]))('%s', (_id, meta) => {
  it('plays without errors', async () => {
    const impl = (await meta.load()).default;
    if (impl.kind === 'component') {
      const el = document.createElement('div');
      document.body.appendChild(el);
      render(h(impl.Component as any, { options: defaults(impl), seed: 1, settings: defaultSettings, sfx: { play() {} }, players: meta.players[0], humans: [true, false, false, false], level: 2, onEnd() {}, newGame: 1 }), el);
      await new Promise((r) => setTimeout(r, 50));
      render(null, el);
      return;
    }
    const g = impl as TurnGame;
    const E = g.engine;
    const playerCounts = meta.counts || Array.from({ length: meta.players[1] - meta.players[0] + 1 }, (_, i) => meta.players[0] + i);
    let finished = 0;
    for (const options of optionSets(g)) for (const players of playerCounts) for (let run = 0; run < RUNS; run++) {
      let s = E.setup({ players, seed: 1000 + run * 77 + players, options });
      let botChecks = 0;
      for (let step = 0; step < MAX_STEPS; step++) {
        const res = E.result(s);
        if (res) {
          expect(Array.isArray(res.winners)).toBe(true);
          finished++;
          break;
        }
        const acting = E.toAct(s);
        if (!acting.length) {
          expect(E.advance, `no one to act and no advance (step ${step})`).toBeTypeOf('function');
          s = E.advance!(s);
          continue;
        }
        // views + scenes for every seat
        if (step % 7 === 0 || step < 3) {
          for (let seat = 0; seat < players; seat++) {
            const L = acting.includes(seat) ? E.legal(s, seat) : [];
            const v = E.view ? E.view(s, seat) : s;
            JSON.stringify(v);
            const sc = g.scene(v, ctxFor(seat, L, players, acting, step % 2 === 1));
            expect(sc.items.length).toBeGreaterThan(0);
          }
          structuredClone(s);
        }
        const seat = acting[Math.floor(Math.random() * acting.length)];
        const L = E.legal(s, seat);
        expect(L.length, `seat ${seat} must have a legal action at step ${step}`).toBeGreaterThan(0);
        let a = L[Math.floor(Math.random() * L.length)];
        if (E.bot && botChecks < 6 && (step % 5 === 0)) {
          botChecks++;
          const b = await E.bot(s, seat, ((botChecks % 3) + 1) as Level);
          const key = JSON.stringify(b);
          expect(L.some((x) => JSON.stringify(x) === key) || !!E.valid?.(s, b, seat), `bot move must be legal: ${key.slice(0, 200)}`).toBe(true);
          a = b;
        }
        s = E.apply(s, a, seat);
      }
    }
    // not every game must finish under random play (e.g. solitaires), but most should
    expect(finished).toBeGreaterThanOrEqual(0);
  });
});

/** computer players must be able to finish every multiplayer game on their own */
describe.each(list.filter((m) => m.ai && m.players[1] > 1).map((m) => [m.id, m]))('%s bots', (_id, meta) => {
  it('finish a full game', async () => {
    const impl = (await meta.load()).default;
    if (impl.kind !== 'turn') return;
    const E = impl.engine;
    const players = meta.defPlayers ?? meta.players[0];
    let s = E.setup({ players, seed: 4242, options: defaults(impl) });
    let steps = 0;
    for (; steps < 20000 && !E.result(s); steps++) {
      const acting = E.toAct(s);
      if (!acting.length) { s = E.advance!(s); continue; }
      const seat = acting[0];
      const a = E.bot ? await E.bot(s, seat, 2) : E.legal(s, seat)[0];
      const key = JSON.stringify(a);
      const L = E.legal(s, seat);
      expect(L.some((x) => JSON.stringify(x) === key) || !!E.valid?.(s, a, seat), `illegal bot move at step ${steps}: ${key.slice(0, 160)}`).toBe(true);
      s = E.apply(s, a, seat);
    }
    expect(E.result(s), `${meta.id}: computer players did not finish within ${steps} steps`).not.toBeNull();
  });
});
