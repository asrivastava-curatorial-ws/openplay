import { it } from 'vitest';
import { GAMES } from '../src/games/registry';
(process.env.DEBUG ? it : it.skip)('debug bot game (set DEBUG=1 GAME=id)', async () => {
  const id = process.env.GAME || 'rummy';
  const g: any = (await GAMES.find((x) => x.id === id)!.load()).default;
  const E = g.engine;
  const o: any = {}; g.options?.forEach((d: any) => (o[d.key] = d.default));
  Object.assign(o, JSON.parse(process.env.OPTS || '{}'));
  let s = E.setup({ players: +(process.env.P || 4), seed: 7, options: o });
  let n = 0; const t0 = Date.now();
  for (; n < 20000 && !E.result(s); n++) {
    const ac = E.toAct(s);
    if (!ac.length) { s = E.advance(s); continue; }
    const a = await E.bot(s, ac[0], 2);
    if (process.env.V) console.log(n, ac[0], JSON.stringify(a).slice(0, 80));
    s = E.apply(s, a, ac[0]);
  }
  console.log(id, 'steps', n, 'ms', Date.now() - t0, JSON.stringify(E.result(s)));
}, 600000);
