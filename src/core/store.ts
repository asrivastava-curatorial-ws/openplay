import { useEffect, useState } from 'preact/hooks';
import type { Level } from './types';

/** localStorage that never throws (private modes, quota, webviews without storage) */
export const disk = {
  get<T>(k: string, d: T): T {
    try {
      const v = localStorage.getItem('openplay:' + k);
      return v == null ? d : (JSON.parse(v) as T);
    } catch {
      return d;
    }
  },
  set(k: string, v: any) {
    try {
      if (v === undefined) localStorage.removeItem('openplay:' + k);
      else localStorage.setItem('openplay:' + k, JSON.stringify(v));
    } catch {
      /* ignore */
    }
  },
};

type Sub<T> = (v: T) => void;
export interface Store<T> {
  get(): T;
  set(v: T | ((p: T) => T)): void;
  sub(f: Sub<T>): () => void;
}

export function store<T>(key: string | null, init: T): Store<T> {
  let v: T = key ? { ...(init as any), ...disk.get(key, {}) } : init;
  if (Array.isArray(init)) v = key ? (disk.get(key, init) as T) : init;
  const subs = new Set<Sub<T>>();
  return {
    get: () => v,
    set(n) {
      v = typeof n === 'function' ? (n as (p: T) => T)(v) : n;
      if (key) disk.set(key, v);
      subs.forEach((f) => f(v));
    },
    sub(f) {
      subs.add(f);
      return () => subs.delete(f);
    },
  };
}

export function useStore<T>(s: Store<T>): T {
  const [v, setV] = useState(s.get());
  useEffect(() => s.sub(setV), [s]);
  return v;
}

export interface Settings {
  theme: 'dark' | 'light' | 'contrast';
  sound: boolean;
  volume: number;
  /** animation: 0 off, 1 normal, 2 fast */
  anim: number;
  botSpeed: number; // ms delay before computer moves
  level: Level;
  name: string;
  cardBack: 'classic' | 'rangoli' | 'circuit' | 'plain';
  fourColor: boolean;
  hints: boolean;
  table: 'green' | 'blue' | 'maroon' | 'slate';
  bigCards: boolean;
}

export const defaultSettings: Settings = {
  theme: 'dark',
  sound: true,
  volume: 0.6,
  anim: 1,
  botSpeed: 550,
  level: 2,
  name: 'You',
  cardBack: 'classic',
  fourColor: false,
  hints: true,
  table: 'green',
  bigCards: false,
};

export const settings = store<Settings>('settings', defaultSettings);

export interface Stat {
  played: number;
  won: number;
  lost: number;
  drawn: number;
  best?: number;
  bestTime?: number;
  streak: number;
  bestStreak: number;
}

export const stats = store<Record<string, Stat>>('stats', {});
export const favourites = store<string[]>('favourites', []);
export const recents = store<string[]>('recents', []);

export function recordResult(id: string, r: { won?: boolean; draw?: boolean; score?: number; lowIsBetter?: boolean; time?: number }) {
  stats.set((all) => {
    const s: Stat = { played: 0, won: 0, lost: 0, drawn: 0, streak: 0, bestStreak: 0, ...(all[id] || {}) };
    s.played++;
    if (r.draw) { s.drawn++; s.streak = 0; }
    else if (r.won) { s.won++; s.streak++; s.bestStreak = Math.max(s.bestStreak, s.streak); }
    else if (r.won === false) { s.lost++; s.streak = 0; }
    if (typeof r.score === 'number') {
      if (s.best == null || (r.lowIsBetter ? r.score < s.best : r.score > s.best)) s.best = r.score;
    }
    if (typeof r.time === 'number' && r.won) {
      if (s.bestTime == null || r.time < s.bestTime) s.bestTime = r.time;
    }
    return { ...all, [id]: s };
  });
}

export function touchRecent(id: string) {
  recents.set((r) => [id, ...r.filter((x) => x !== id)].slice(0, 12));
}

export function toggleFav(id: string) {
  favourites.set((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));
}

export const saves = {
  get: (id: string) => disk.get<any>('save:' + id, null),
  set: (id: string, v: any) => disk.set('save:' + id, v),
  clear: (id: string) => disk.set('save:' + id, undefined),
};
