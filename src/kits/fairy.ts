/** Optional Fairy-Stockfish (WebAssembly, multi-threaded) for the hard level of Shogi and Xiangqi.
 *  It needs a cross-origin-isolated page (SharedArrayBuffer); when that is missing or the engine
 *  fails, callers fall back to OpenPlay's own search. */
import { getEngine } from './uci';

let broken = false;

export async function fairyMove(variant: string, fen: string, ms: number): Promise<string | null> {
  if (broken || typeof SharedArrayBuffer === 'undefined' || !(globalThis as any).crossOriginIsolated) return null;
  if ((import.meta as any).env?.MODE === 'test') return null;
  try {
    const eng = await getEngine('fairy-worker.js');
    if (!eng) { broken = true; return null; }
    return await eng.best([`setoption name UCI_Variant value ${variant}`, 'ucinewgame', `position fen ${fen}`], `go movetime ${ms}`, ms + 8000);
  } catch {
    broken = true;
    return null;
  }
}
