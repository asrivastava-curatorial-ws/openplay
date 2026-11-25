/** Seeded randomness that lives inside game state (s.seed), so games replay identically
 *  and the WiFi host stays authoritative. mulberry32. */
export interface Seeded { seed: number }

export interface Rng {
  f(): number;
  int(n: number): number;
  range(a: number, b: number): number;
  pick<T>(a: T[]): T;
  shuffle<T>(a: T[]): T[];
  chance(p: number): boolean;
}

export function rng(h: Seeded): Rng {
  const f = () => {
    let t = (h.seed = (h.seed + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n: number) => Math.floor(f() * n);
  return {
    f,
    int,
    range: (a, b) => a + int(b - a + 1),
    pick: (a) => a[int(a.length)],
    shuffle: (a) => {
      for (let i = a.length - 1; i > 0; i--) {
        const j = int(i + 1);
        const t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    },
    chance: (p) => f() < p,
  };
}

/** throwaway rng for bots and visuals */
export const R: Rng = rng({ seed: (Math.random() * 2 ** 32) | 0 });

export const newSeed = () => (Math.random() * 2 ** 32) >>> 0;
