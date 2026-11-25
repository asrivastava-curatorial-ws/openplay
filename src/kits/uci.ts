/** Talks UCI to Stockfish / Fairy-Stockfish running as a WebAssembly worker. */
const engines = new Map<string, Promise<UciEngine | null>>();

export class UciEngine {
  private w: Worker;
  private lines: ((l: string) => void)[] = [];
  private queue: Promise<any> = Promise.resolve();
  constructor(w: Worker) {
    this.w = w;
    w.onmessage = (e) => {
      const msg = typeof e.data === 'string' ? e.data : String(e.data?.data ?? e.data);
      for (const l of msg.split('\n')) this.lines.slice().forEach((f) => f(l));
    };
  }
  send(cmd: string) { this.w.postMessage(cmd); }
  waitFor(prefix: string, ms = 15000): Promise<string> {
    return new Promise((res, rej) => {
      const t = setTimeout(() => { this.lines = this.lines.filter((x) => x !== f); rej(new Error('engine timeout')); }, ms);
      const f = (l: string) => {
        if (l.startsWith(prefix)) { clearTimeout(t); this.lines = this.lines.filter((x) => x !== f); res(l); }
      };
      this.lines.push(f);
    });
  }
  /** serialised: one search at a time */
  best(setup: string[], go: string, ms = 20000): Promise<string | null> {
    const run = async () => {
      this.send('stop');
      for (const c of setup) this.send(c);
      this.send('isready');
      await this.waitFor('readyok');
      this.send(go);
      const l = await this.waitFor('bestmove', ms);
      const mv = l.split(/\s+/)[1];
      return mv && mv !== '(none)' ? mv : null;
    };
    const p = this.queue.then(run, run);
    this.queue = p.catch(() => null);
    return p;
  }
}

function baseUrl() {
  if (typeof document !== 'undefined') return document.baseURI;
  return (self as any).location?.href || '/';
}

/** file: path under public/engines/ ; init: extra UCI commands after "uci" */
export function getEngine(file: string, init: string[] = []): Promise<UciEngine | null> {
  if (!engines.has(file)) {
    engines.set(file, (async () => {
      try {
        if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') return null;
        const w = new Worker(new URL('engines/' + file, baseUrl()).href);
        const e = new UciEngine(w);
        const failed = new Promise<null>((res) => { w.onerror = () => res(null); });
        e.send('uci');
        const ok = await Promise.race([e.waitFor('uciok', 12000).then(() => e), failed]);
        if (!ok) { w.terminate(); return null; }
        for (const c of init) e.send(c);
        return e;
      } catch {
        return null;
      }
    })());
  }
  return engines.get(file)!;
}
