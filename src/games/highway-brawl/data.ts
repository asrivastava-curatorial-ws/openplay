/** Highway Brawl data: bikes, riders, rivals, the two tracks and the five levels. All names are OpenPlay's own. */

export type Weapon = '' | 'club' | 'chain' | 'lathi';
export const WEAPON: Record<Exclude<Weapon, ''>, { name: string; dmg: number; reach: number; speed: number }> = {
  club: { name: 'club', dmg: 24, reach: 0.28, speed: 0.42 },
  chain: { name: 'chain', dmg: 20, reach: 0.33, speed: 0.3 },
  lathi: { name: 'lathi', dmg: 22, reach: 0.31, speed: 0.45 },
};

export interface Bike { id: string; name: string; cls: 'Rat' | 'Sport' | 'Super'; price: number; top: number; accel: number; grip: number; tough: number; nitro: number; col: string }
export const BIKES: Bike[] = [
  { id: 'rattler', name: 'Rattler 250', cls: 'Rat', price: 900, top: 168, accel: 0.75, grip: 0.8, tough: 150, nitro: 0, col: '#8b949e' },
  { id: 'mule', name: 'Mule 350', cls: 'Rat', price: 2000, top: 182, accel: 0.8, grip: 0.82, tough: 160, nitro: 0, col: '#9e6a03' },
  { id: 'tusker', name: 'Tusker 500', cls: 'Rat', price: 3500, top: 196, accel: 0.84, grip: 0.8, tough: 175, nitro: 0, col: '#6e4b2a' },
  { id: 'kestrel', name: 'Kestrel 400', cls: 'Sport', price: 5500, top: 210, accel: 0.98, grip: 0.92, tough: 110, nitro: 0, col: '#1f6feb' },
  { id: 'shikra', name: 'Shikra 600', cls: 'Sport', price: 8500, top: 224, accel: 1.04, grip: 0.9, tough: 115, nitro: 0, col: '#bf3989' },
  { id: 'cheetah', name: 'Cheetah 750', cls: 'Sport', price: 12500, top: 238, accel: 1.1, grip: 0.88, tough: 120, nitro: 0, col: '#e3b341' },
  { id: 'garuda', name: 'Garuda 900', cls: 'Super', price: 17500, top: 250, accel: 1.15, grip: 0.86, tough: 125, nitro: 3, col: '#da3633' },
  { id: 'vajra', name: 'Vajra 1000', cls: 'Super', price: 24000, top: 262, accel: 1.2, grip: 0.85, tough: 130, nitro: 4, col: '#3fb950' },
  { id: 'agni', name: 'Agni 1200', cls: 'Super', price: 32000, top: 276, accel: 1.26, grip: 0.84, tough: 135, nitro: 5, col: '#f0883e' },
];

export interface Rider { name: string; nick: string; bio: string; cash: number; bike: string; weapon: Weapon; hp: number; punch: number; col: string }
export const RIDERS: Rider[] = [
  { name: 'Arjun', nick: 'Ace', bio: 'Grew up fixing bikes in his uncle\'s garage. Steady, fair and fast.', cash: 1200, bike: 'kestrel', weapon: '', hp: 100, punch: 1, col: '#e5534b' },
  { name: 'Meera', nick: 'Storm', bio: 'Former courier who knows every shortcut and every cop by name.', cash: 2500, bike: 'mule', weapon: '', hp: 95, punch: 0.95, col: '#a371f7' },
  { name: 'Kabir', nick: 'Brick', bio: 'Wrestler turned rider. Slow bike, heavy hands, carries a club.', cash: 700, bike: 'rattler', weapon: 'club', hp: 125, punch: 1.3, col: '#3fb950' },
  { name: 'Zoya', nick: 'Neon', bio: 'Rich kid on a borrowed sport bike. Very fast, very fragile.', cash: 5000, bike: 'shikra', weapon: '', hp: 80, punch: 0.85, col: '#39c5cf' },
  { name: 'Vikram', nick: 'Diesel', bio: 'Truck driver by day. Tough as a tyre and twice as mean.', cash: 900, bike: 'tusker', weapon: 'chain', hp: 115, punch: 1.15, col: '#f0883e' },
  { name: 'Leela', nick: 'Viper', bio: 'Quiet, patient, and quick with a chain when someone gets close.', cash: 1800, bike: 'kestrel', weapon: 'chain', hp: 90, punch: 1.05, col: '#db61a2' },
  { name: 'Rohan', nick: 'Rookie', bio: 'First season. Plenty of cash from a cricket bet, no experience.', cash: 8000, bike: 'rattler', weapon: '', hp: 90, punch: 0.9, col: '#e3b341' },
  { name: 'Tara', nick: 'Ghost', bio: 'Nobody sees her coming — until she is already past.', cash: 3000, bike: 'shikra', weapon: '', hp: 85, punch: 1, col: '#c9d1d9' },
];

export const RIVALS = ['Bunty', 'Chhotu', 'Pinky', 'Sultan', 'Raka', 'Bijli', 'Tiger', 'Rani', 'Sheru', 'Lucky', 'Guddu', 'Jugnu', 'Kalia', 'Babli', 'Monty', 'Dolly'];

export interface Theme {
  sky: [string, string]; grass: [string, string]; rumble: [string, string]; road: [string, string]; lane: string; centre: string; fog: string; hills: string; far: string;
}
export interface Track { id: 'city' | 'ghats'; name: string; blurb: string; theme: Theme; traffic: number; cops: number; curve: number; hills: number; peds: number; cows: number }
export const TRACKS: Track[] = [
  {
    id: 'city', name: 'City Circuit', blurb: 'Flyovers, markets and heavy traffic through the old city. Cops everywhere.',
    theme: { sky: ['#5b6b80', '#e8a87c'], grass: ['#5e5e5e', '#575757'], rumble: ['#e6e6e6', '#d4a017'], road: ['#4b4f55', '#474a50'], lane: '#e6edf3', centre: '#f2cc60', fog: '#d9a37c', hills: '#7d8590', far: '#9aa3ad' },
    traffic: 1.4, cops: 1.2, curve: 0.55, hills: 0.35, peds: 1, cows: 0.5,
  },
  {
    id: 'ghats', name: 'Ghat Highway', blurb: 'A winding road over the Western Ghats: hairpins, forests, waterfalls and the sea.',
    theme: { sky: ['#2f6fb5', '#bfe3ff'], grass: ['#2f6b2f', '#2a612a'], rumble: ['#f5f5f5', '#c62828'], road: ['#5c5f66', '#565a61'], lane: '#e6edf3', centre: '#f2cc60', fog: '#bcd7ee', hills: '#3f6e4a', far: '#7aa392' },
    traffic: 0.7, cops: 0.6, curve: 1.25, hills: 1.3, peds: 0, cows: 1,
  },
];

export interface LevelCfg { km: number; prize: number; fine: number; repair: number; skill: number; aggr: number; traffic: number; cops: number }
export const LEVELS: LevelCfg[] = [
  { km: 4, prize: 1500, fine: 500, repair: 600, skill: 0.82, aggr: 0.6, traffic: 0.7, cops: 1 },
  { km: 5, prize: 2600, fine: 800, repair: 1000, skill: 0.86, aggr: 0.8, traffic: 0.85, cops: 2 },
  { km: 6, prize: 4000, fine: 1200, repair: 1500, skill: 0.9, aggr: 1, traffic: 1, cops: 2 },
  { km: 7, prize: 6000, fine: 1700, repair: 2100, skill: 0.93, aggr: 1.2, traffic: 1.15, cops: 3 },
  { km: 8, prize: 9000, fine: 2400, repair: 3000, skill: 0.945, aggr: 1.4, traffic: 1.3, cops: 4 },
];
/** share of the purse by finishing place (1st … 5th) */
export const PURSE = [1, 0.7, 0.5, 0.3, 0.15];

export const GOSSIP = [
  'Hit a rider just as he swings his club and the club is yours.',
  'The cops carry lathis. Get knocked off near one and you are paying a fine.',
  'Super bikes carry nitro. Press Space — or tap ↑ twice — and hang on.',
  'The oncoming lane is the fastest way past traffic. Also the fastest way to hospital.',
  'Cows have right of way. Always.',
  'A wrecked bike costs money to fix. If you cannot pay, the season is over.',
  'Finish in the top three on both tracks to move up a level.',
  'Rat bikes are slow but they take a beating. Sport bikes do not.',
  'Kick with Shift and a hit key. Slower than a punch, but it hurts.',
  'Somebody at the next table swears the old riders typed xyzzy mid-race. Then something about spoons.',
  'Bunty always rides in the middle of the road. Go round him on the left.',
  'In the Ghats the hairpins come up fast. Brake before the turn, not in it.',
  'Grass slows you down. Walls and trees stop you dead.',
];
