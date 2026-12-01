/** Every playable game: the built-in ones from the registry plus any game packs installed on this device. */
import type { GameMeta } from '../core/types';
import { gamePacks, isPackId, packMeta, type PackInfo } from '../core/gamepacks';
import { GAMES } from './registry';

export const allGames = (packs: PackInfo[] = gamePacks.get()): GameMeta[] => (packs.length ? [...GAMES, ...packs.map(packMeta)] : GAMES);
export const findGame = (id: string): GameMeta | undefined => GAMES.find((g) => g.id === id) ?? (isPackId(id) ? gamePacks.get().map(packMeta).find((g) => g.id === id) : undefined);
