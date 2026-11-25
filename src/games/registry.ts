import type { Category, GameMeta, IconSpec } from '../core/types';

type Flags = { lan?: boolean; ai?: boolean; def?: number; tags?: string[] };
const G = (id: string, name: string, cat: Category, blurb: string, players: [number, number], icon: IconSpec, load: GameMeta['load'], f: Flags = {}): GameMeta => ({
  id, name, cat, blurb, players, icon, load, lan: f.lan, ai: f.ai, defPlayers: f.def, tags: f.tags,
});

/** Every game in OpenPlay. Code for each game loads only when it is opened. */
export const GAMES: GameMeta[] = [
  // ---------- solitaire ----------
  G('klondike', 'Klondike Solitaire', 'solitaire', 'The classic patience: build suits from Ace to King.', [1, 1], { m: 'solitaire', t: '♥' }, () => import('./klondike'), { tags: ['solitaire', 'patience', 'windows'] }),
  // ---------- cards ----------
  G('hearts', 'Hearts', 'cards', 'Dodge the hearts and the Queen of Spades.', [4, 4], { m: 'cards', t: '♥' }, () => import('./hearts'), { lan: true, ai: true, tags: ['trick', 'windows'] }),
  // ---------- board ----------
  G('chess', 'Chess', 'board', 'The royal game, with a Stockfish opponent.', [2, 2], { m: 'piece', t: '♞', c: '#6e4a2a' }, () => import('./chess'), { lan: true, ai: true, tags: ['strategy', 'windows', 'titans'] }),
  G('tictactoe', 'Tic Tac Toe', 'board', 'Three in a row on a small grid.', [2, 2], { m: 'grid', t: 'XOXOX.O.X', c: '#58a6ff', c2: '#8b949e' }, () => import('./tictactoe'), { lan: true, ai: true, tags: ['noughts', 'crosses', 'kids'] }),
  // ---------- puzzle ----------
  G('mines', 'Mines', 'puzzle', 'Clear the field without touching a mine.', [1, 1], { m: 'mine' }, () => import('./mines'), { tags: ['windows', 'logic'] }),
  // ---------- arcade ----------
  G('blockfall', 'Blockfall', 'arcade', 'Rotate falling blocks and complete the rows.', [1, 1], { m: 'blocks' }, () => import('./blockfall'), { tags: ['falling', 'blocks'] }),
];
