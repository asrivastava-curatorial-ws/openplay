export const clone: <T>(o: T) => T =
  typeof structuredClone === 'function' ? (o) => structuredClone(o) : (o) => JSON.parse(JSON.stringify(o));

export const range = (n: number, from = 0) => Array.from({ length: n }, (_, i) => i + from);
export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
export const max = (a: number[]) => a.reduce((x, y) => (y > x ? y : x), -Infinity);
export const min = (a: number[]) => a.reduce((x, y) => (y < x ? y : x), Infinity);
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export const same = (a: any, b: any) => JSON.stringify(a) === JSON.stringify(b);
export const last = <T>(a: T[]): T | undefined => a[a.length - 1];
export const argmax = (a: number[]) => a.reduce((bi, v, i) => (v > a[bi] ? i : bi), 0);
export const argmin = (a: number[]) => a.reduce((bi, v, i) => (v < a[bi] ? i : bi), 0);
export const count = <T>(a: T[], f: (x: T) => boolean) => a.reduce((n, x) => n + (f(x) ? 1 : 0), 0);
export const uniq = <T>(a: T[]) => [...new Set(a)];
export const remove = <T>(a: T[], x: T) => { const i = a.indexOf(x); if (i >= 0) a.splice(i, 1); return i >= 0; };
export function shuffleCopy<T>(a: T[]): T[] {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}
export function pickMax<T>(a: T[], score: (x: T) => number): T {
  let best = a[0], bs = -Infinity;
  for (const x of a) { const s = score(x); if (s > bs) { bs = s; best = x; } }
  return best;
}
export function combos<T>(a: T[], k: number): T[][] {
  const out: T[][] = [];
  const rec = (start: number, cur: T[]) => {
    if (cur.length === k) { out.push(cur.slice()); return; }
    for (let i = start; i < a.length; i++) { cur.push(a[i]); rec(i + 1, cur); cur.pop(); }
  };
  rec(0, []);
  return out;
}
export const fmtTime = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
export const isTauri = () => typeof window !== 'undefined' && !!(window as any).__TAURI_INTERNALS__;

/** "You pays" → "You pay": fix the verb after a seat name that turned out to be "You" */
export const youVerbs = (m: string) => m.replace(/\bYou (is|does|goes|has|[a-z]+s)\b/g, (_, v: string) => 'You ' + ({ is: 'are', does: 'do', goes: 'go', has: 'have' }[v] ?? v.slice(0, -1)));
