import type { Category, GameMeta, IconSpec } from '../core/types';

type Flags = { lan?: boolean; ai?: boolean; def?: number; tags?: string[] };
const G = (id: string, name: string, cat: Category, blurb: string, players: [number, number], icon: IconSpec, load: GameMeta['load'], f: Flags = {}): GameMeta => ({
  id, name, cat, blurb, players, icon, load, lan: f.lan, ai: f.ai, defPlayers: f.def, tags: f.tags,
});

/** Every game in OpenPlay. Code for each game loads only when it is opened. */
export const GAMES: GameMeta[] = [
  // ---------- solitaire ----------
  G('klondike', 'Klondike Solitaire', 'solitaire', 'The classic patience: build suits from Ace to King.', [1, 1], { m: 'solitaire', t: '♥' }, () => import('./klondike'), { tags: ['solitaire', 'patience', 'windows'] }),
  G('spider', 'Spider Solitaire', 'solitaire', 'Two decks, ten columns — build runs from King to Ace.', [1, 1], { m: 'solitaire', t: '♠' }, () => import('./spider'), { tags: ['patience', 'windows'] }),
  G('freecell', 'FreeCell', 'solitaire', 'Every card face up; four free cells to plan with.', [1, 1], { m: 'solitaire', t: '♦' }, () => import('./freecell'), { tags: ['patience', 'windows'] }),
  G('pyramid', 'Pyramid Solitaire', 'solitaire', 'Pair cards that add up to 13 to clear the pyramid.', [1, 1], { m: 'card', t: '13', c: '#cf222e' }, () => import('./pyramid'), { tags: ['patience'] }),
  G('golf', 'Golf Solitaire', 'solitaire', 'Play cards one higher or lower — fewest left wins.', [1, 1], { m: 'card', t: '±1', c: '#1a7f37' }, () => import('./golf'), { tags: ['patience'] }),
  G('tripeaks', 'TriPeaks Solitaire', 'solitaire', 'Clear three peaks with long runs of cards.', [1, 1], { m: 'solitaire', t: '♣' }, () => import('./tripeaks'), { tags: ['patience'] }),
  G('mahjong-solitaire', 'Mahjong Solitaire', 'solitaire', 'Match free tiles in pairs across six layouts.', [1, 1], { m: 'mahjong', t: '發', c: '#2e7d32' }, () => import('./mahjong-solitaire'), { tags: ['tiles', 'titans', 'shanghai'] }),
  G('domino-zen', 'Domino Zen', 'solitaire', 'A calm matching solitaire played with dominoes.', [1, 1], { m: 'domino' }, () => import('./domino-zen'), { tags: ['tiles', 'zen', 'bones'] }),
  // ---------- cards ----------
  G('hearts', 'Hearts', 'cards', 'Dodge the hearts and the Queen of Spades.', [4, 4], { m: 'cards', t: '♥' }, () => import('./hearts'), { lan: true, ai: true, tags: ['trick', 'windows'] }),
  G('spades', 'Spades', 'cards', 'Bid your tricks with a partner; spades are trumps.', [4, 4], { m: 'cards', t: '♠' }, () => import('./spades'), { lan: true, ai: true, tags: ['trick', 'partners', 'windows'] }),
  G('euchre', 'Euchre', 'cards', 'Quick partnership game with bowers and 24 cards.', [4, 4], { m: 'card', t: 'J', c: '#1f2328' }, () => import('./euchre'), { lan: true, ai: true, tags: ['trick', 'partners'] }),
  G('whist', 'Whist', 'cards', 'The classic English trick-taking game for partners.', [4, 4], { m: 'cards', t: '♣' }, () => import('./whist'), { lan: true, ai: true, tags: ['trick', 'partners'] }),
  G('bridge', 'Contract Bridge', 'cards', 'Bid, declare and defend — Chicago scoring.', [4, 4], { m: 'card', t: '3NT', c: '#0969da' }, () => import('./bridge'), { lan: true, ai: true, tags: ['trick', 'partners', 'auction'] }),
  G('pinochle', 'Pinochle', 'cards', 'Meld, bid and take counters with a partner.', [4, 4], { m: 'card', t: 'Q♠', c: '#1f2328' }, () => import('./pinochle'), { lan: true, ai: true, tags: ['trick', 'partners', 'meld'] }),
  G('pitch', 'Pitch', 'cards', 'Bid for High, Low, Jack and Game.', [2, 4], { m: 'card', t: 'HLJG', c: '#cf222e' }, () => import('./pitch'), { lan: true, ai: true, def: 4, tags: ['trick', 'auction', 'setback'] }),
  G('crazy-eights', 'Crazy Eights', 'cards', 'Match suit or rank — eights are wild.', [2, 6], { m: 'card', t: '8', c: '#cf222e' }, () => import('./crazy-eights'), { lan: true, ai: true, def: 4, tags: ['shedding', 'kids'] }),
  G('old-maid', 'Old Maid', 'cards', 'Pair up your cards and dodge the lonely queen.', [2, 6], { m: 'card', t: 'Q', c: '#cf222e' }, () => import('./old-maid'), { lan: true, ai: true, def: 4, tags: ['kids'] }),
  G('go-fish', 'Go Fish', 'cards', 'Ask for ranks and collect books of four.', [2, 6], { m: 'card', t: '?', c: '#0969da' }, () => import('./go-fish'), { lan: true, ai: true, def: 3, tags: ['kids'] }),
  G('rummy', 'Rummy', 'cards', 'Indian 13-card Rummy or Western Rummy with lay-offs.', [2, 6], { m: 'cards', t: '♦' }, () => import('./rummy'), { lan: true, ai: true, def: 4, tags: ['meld', 'indian', 'pool', '500'] }),
  G('gin-rummy', 'Gin Rummy', 'cards', 'Knock or go gin — the two-player rummy classic.', [2, 2], { m: 'card', t: 'GIN', c: '#1a7f37' }, () => import('./gin-rummy'), { lan: true, ai: true, tags: ['meld', 'gin'] }),
  G('canasta', 'Canasta', 'cards', 'Partners build canastas with two decks and jokers.', [4, 4], { m: 'cards', t: '♥' }, () => import('./canasta'), { lan: true, ai: true, tags: ['meld', 'partners'] }),
  G('cribbage', 'Cribbage', 'cards', 'Peg to 121 with fifteens, pairs and runs.', [2, 2], { m: 'card', t: '15', c: '#9a6700' }, () => import('./cribbage'), { lan: true, ai: true, tags: ['pegging'] }),
  G('war', 'War', 'cards', 'Flip cards — the higher card wins. Watch for war!', [2, 2], { m: 'cards', t: '♦' }, () => import('./war'), { lan: true, ai: true, tags: ['kids', 'luck'] }),
  // ---------- casino ----------
  G('holdem', "Texas Hold'em", 'casino', 'No-limit poker: two hole cards, five on the board.', [2, 8], { m: 'cards', t: '♠' }, () => import('./holdem'), { lan: true, ai: true, def: 6, tags: ['poker', 'chips'] }),
  G('omaha', 'Omaha', 'casino', 'Pot-limit poker with four hole cards — use exactly two.', [2, 8], { m: 'card', t: 'PLO', c: '#8250df' }, () => import('./omaha'), { lan: true, ai: true, def: 6, tags: ['poker', 'chips'] }),
  G('five-card-draw', 'Five Card Draw', 'casino', 'Bet, swap up to three cards, bet again.', [2, 6], { m: 'card', t: '5', c: '#1f2328' }, () => import('./five-card-draw'), { lan: true, ai: true, def: 4, tags: ['poker', 'chips'] }),
  G('seven-card-stud', 'Seven Card Stud', 'casino', 'Fixed-limit stud: four cards up, three down.', [2, 7], { m: 'card', t: '7', c: '#cf222e' }, () => import('./seven-card-stud'), { lan: true, ai: true, def: 5, tags: ['poker', 'chips'] }),
  G('blackjack', 'Blackjack', 'casino', 'Beat the dealer to 21 — split, double or stand.', [1, 4], { m: 'chip', t: '21', c: '#1a7f37' }, () => import('./blackjack'), { lan: true, ai: true, def: 1, tags: ['21', 'pontoon', 'chips'] }),
  G('baccarat', 'Baccarat', 'casino', 'Back the Player, the Banker or a tie.', [1, 4], { m: 'chip', t: '9', c: '#cf222e' }, () => import('./baccarat'), { lan: true, ai: true, def: 1, tags: ['punto banco', 'chips'] }),
  G('video-poker', 'Video Poker', 'casino', 'Jacks or Better and Deuces Wild machines.', [1, 1], { m: 'chip', t: 'JoB', c: '#0969da' }, () => import('./video-poker'), { tags: ['poker', 'machine'] }),
  G('pai-gow', 'Pai Gow Poker', 'casino', 'Split seven cards into a high and a low hand.', [1, 1], { m: 'chip', t: '7·2', c: '#9a6700' }, () => import('./pai-gow'), { tags: ['poker', 'joker'] }),
  // ---------- strategy ----------
  G('tile-rummy', 'Tile Rummy', 'strategy', 'Play runs and groups of numbered tiles.', [2, 4], { m: 'tiles', t: '789', c: '#cf222e', c2: '#fbf7ea' }, () => import('./tile-rummy'), { lan: true, ai: true, def: 4, tags: ['tiles', 'rummy squares'] }),
  // ---------- board ----------
  G('chess', 'Chess', 'board', 'The royal game, with a Stockfish opponent.', [2, 2], { m: 'piece', t: '♞', c: '#6e4a2a' }, () => import('./chess'), { lan: true, ai: true, tags: ['strategy', 'windows', 'titans'] }),
  G('tictactoe', 'Tic Tac Toe', 'board', 'Three in a row on a small grid.', [2, 2], { m: 'grid', t: 'XOXOX.O.X', c: '#58a6ff', c2: '#8b949e' }, () => import('./tictactoe'), { lan: true, ai: true, tags: ['noughts', 'crosses', 'kids'] }),
  // ---------- puzzle ----------
  G('mines', 'Mines', 'puzzle', 'Clear the field without touching a mine.', [1, 1], { m: 'mine' }, () => import('./mines'), { tags: ['windows', 'logic'] }),
  // ---------- arcade ----------
  G('blockfall', 'Blockfall', 'arcade', 'Rotate falling blocks and complete the rows.', [1, 1], { m: 'blocks' }, () => import('./blockfall'), { tags: ['falling', 'blocks'] }),
];
