import type { Action, Level, TurnGame } from './types';

/** Runs a computer move. Heavy searches go to a Web Worker so animations stay smooth;
 *  if workers are unavailable the move is computed on the main thread. */
let worker: Worker | null = null;
let workerBroken = false;
let seq = 0;
const pending = new Map<number, { res: (a: Action) => void; rej: (e: any) => void }>();

function getWorker(): Worker | null {
  if (workerBroken || typeof Worker === 'undefined') return null;
  if (!worker) {
    try {
      worker = new Worker(new URL('./botWorker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e) => {
        const p = pending.get(e.data.id);
        if (!p) return;
        pending.delete(e.data.id);
        if (e.data.err) p.rej(new Error(e.data.err));
        else p.res(e.data.a);
      };
      worker.onerror = () => {
        workerBroken = true;
        pending.forEach((p) => p.rej(new Error('worker error')));
        pending.clear();
        worker = null;
      };
    } catch {
      workerBroken = true;
      return null;
    }
  }
  return worker;
}

const randomMove = (g: TurnGame, s: any, seat: number) => {
  const L = g.engine.legal(s, seat);
  return L[Math.floor(Math.random() * L.length)];
};

export async function runBot(gameId: string, g: TurnGame, state: any, seat: number, level: Level): Promise<Action> {
  if (!g.engine.bot) return randomMove(g, state, seat);
  if (g.workerBot) {
    const w = getWorker();
    if (w) {
      try {
        return await new Promise<Action>((res, rej) => {
          const id = ++seq;
          pending.set(id, { res, rej });
          w.postMessage({ id, gameId, state, seat, level });
          setTimeout(() => {
            if (pending.has(id)) { pending.delete(id); rej(new Error('bot timeout')); }
          }, 20000);
        });
      } catch {
        /* fall through to main thread */
      }
    }
  }
  await new Promise((r) => setTimeout(r, 0));
  return await g.engine.bot(state, seat, level);
}
