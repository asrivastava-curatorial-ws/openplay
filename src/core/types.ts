import type { FunctionComponent } from 'preact';
import type { Scene } from './scene';
import type { Settings } from './store';
import type { Sfx, SfxName } from './audio';
import type { LiveConn } from '../net/live';

export type Category =
  | 'cards' | 'solitaire' | 'casino' | 'board' | 'traditional'
  | 'strategy' | 'dice' | 'puzzle' | 'word' | 'arcade';

export type Level = 1 | 2 | 3;

export interface Result {
  winners: number[];
  scores?: number[];
  text?: string;
  draw?: boolean;
  /** single-player games: lower score is better (moves, cards left) */
  low?: boolean;
  /** single-player games: time taken in ms (kept as the best time when won) */
  time?: number;
}

export interface OptionDef {
  key: string;
  label: string;
  type: 'select' | 'toggle' | 'number';
  default: any;
  choices?: { value: any; label: string }[];
  min?: number;
  max?: number;
  /** only show when this predicate on current options is true */
  when?: (o: Record<string, any>) => boolean;
}

export interface SetupOpts {
  players: number;
  seed: number;
  options: Record<string, any>;
}

/** Every action is plain JSON. `path` is the sequence of scene ids the player clicks to perform it.
 *  Ids beginning with "@" are buttons. When `set` is true the non-button ids may be chosen in any order. */
export interface Action {
  path?: string[];
  label?: string;
  set?: boolean;
  [k: string]: any;
}

export interface TurnEngine<S = any, A extends Action = Action, V = any> {
  /** true when players hold secret information (hands, racks) */
  hidden?: boolean;
  setup(o: SetupOpts): S;
  /** seats that must act now; empty while an automatic step is pending or when the game is over */
  toAct(s: S): number[];
  legal(s: S, seat: number): A[];
  /** games with free choices (any angle, any power) list only samples in legal(); this decides about
   *  everything else: the cleaned-up action, or null */
  valid?(s: S, a: any, seat: number): A | null;
  apply(s: S, a: A, seat: number): S;
  /** what `seat` is allowed to see; seat -1 = spectator */
  view?(s: S, seat: number): V;
  result(s: S): Result | null;
  bot?(s: S, seat: number, level: Level): A | Promise<A>;
  /** automatic step (collect trick, deal next round) when toAct() is empty and the game is not over */
  advance?(s: S): S;
  pause?(s: S): number;
  /** pause() is the length of an animation: do not shorten it for quick computer players */
  steady?: boolean;
  status?(s: S, seat: number): string;
  /** seats still taking part (casino tables: not cashed out or broke). When none of them is a
   *  person any more, the session ends the game at once with finish(). */
  active?(s: S): number[];
  finish?(s: S): S;
  /** real-time games: when only people are left to act, expire(s) runs after timeout(s) ms */
  timeout?(s: S): number | null;
  expire?(s: S): S;
}

export interface SceneCtx {
  seat: number;
  legal: Action[];
  names: string[];
  portrait: boolean;
  players: number;
  local: boolean[];
  settings: Settings;
  acting: number[];
}

export type SceneFn<V = any> = (v: V, ctx: SceneCtx) => Scene;

export interface TurnGame<S = any, A extends Action = Action, V = any> {
  kind: 'turn';
  engine: TurnEngine<S, A, V>;
  scene: SceneFn<V>;
  options?: OptionDef[];
  rules: string;
  /** run the computer player in a Web Worker (heavy searches) */
  workerBot?: boolean;
  /** sound for an action (default: card or move sound) */
  sound?(a: Action): SfxName | null;
  /** role of each seat shown in setup, e.g. White / Black, Goats / Tigers */
  seatLabels?(options: Record<string, any>, players: number): string[];
  /** an alternative full view (e.g. a 3D board) used instead of the scene when it says so for these options */
  custom?: { /** guests on WiFi see it as well */ remote?: boolean; when(options: Record<string, any>): boolean; load(): Promise<{ default: FunctionComponent<CustomViewProps<V>> }> };
}

export interface CustomViewProps<V = any> {
  view: V;
  legal: Action[];
  interactive: boolean;
  seat: number;
  names: string[];
  hint: Action | null;
  onAction(a: Action): void;
  /** seats played on this device */
  local?: boolean[];
}

export interface EndInfo {
  won?: boolean;
  draw?: boolean;
  score?: number;
  /** lower is better when true (e.g. time, moves) */
  lowIsBetter?: boolean;
  time?: number;
  text?: string;
  /** only count it: the game has its own result screen and sounds */
  quiet?: boolean;
}

export interface GameProps {
  options: Record<string, any>;
  seed: number;
  settings: Settings;
  sfx: Sfx;
  players: number;
  /** seats for local multiplayer component games: true = human, false = computer */
  humans: boolean[];
  level: Level;
  onEnd(e: EndInfo): void;
  /** register a handler for the toolbar's "New game" button */
  newGame: number;
}

export interface ComponentGame {
  kind: 'component';
  Component: FunctionComponent<GameProps>;
  options?: OptionDef[];
  rules: string;
  /** supports local multi-human seats (air hockey, carrom) */
  localPlayers?: boolean;
  /** real-time WiFi play: what a guest sees. The host's side is part of Component (see net/live.ts) */
  Remote?: FunctionComponent<RemoteProps>;
}
export interface RemoteProps {
  conn: LiveConn;
  settings: Settings;
  sfx: Sfx;
}

export type GameImpl = TurnGame | ComponentGame;

export interface IconSpec {
  /** motif */
  m: string;
  /** main glyph / text */
  t?: string;
  /** accent colour */
  c?: string;
  /** second colour */
  c2?: string;
  /** a picture (data: URL) used instead of the motif — game packs bring their own icon */
  img?: string;
}

export interface GameMeta {
  id: string;
  name: string;
  cat: Category;
  blurb: string;
  players: [number, number];
  /** playable over WiFi */
  lan?: boolean;
  /** has computer opponents */
  ai?: boolean;
  icon: IconSpec;
  tags?: string[];
  /** default number of players in setup */
  defPlayers?: number;
  /** allowed player counts when not every number in the range works */
  counts?: number[];
  load(): Promise<{ default: GameImpl }>;
}

export type SeatKind = 'human' | 'bot' | 'remote' | 'open';

export interface SeatCfg {
  kind: SeatKind;
  name: string;
  level?: Level;
  client?: number;
}
