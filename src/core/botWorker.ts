/// <reference lib="webworker" />
import { GAMES } from '../games/registry';
import type { TurnGame } from './types';

const cache = new Map<string, TurnGame>();

self.onmessage = async (e: MessageEvent) => {
  const { id, gameId, state, seat, level } = e.data;
  try {
    let g = cache.get(gameId);
    if (!g) {
      const meta = GAMES.find((x) => x.id === gameId);
      if (!meta) throw new Error('unknown game ' + gameId);
      g = (await meta.load()).default as TurnGame;
      cache.set(gameId, g);
    }
    const a = await g.engine.bot!(state, seat, level);
    (self as any).postMessage({ id, a });
  } catch (err) {
    (self as any).postMessage({ id, err: String(err) });
  }
};
