/** Jugaad Jets — the parts list: the robots, their launchers, what you can tape onto a launcher,
 *  the gadgets you throw, what crates hold, the creatures of the Night Siege and the house rules.
 *  Everything here is plain data; engine.ts gives it its behaviour and art.ts its looks. */

export type LauncherK = 'goti' | 'nutbolt' | 'soda' | 'stapler' | 'pichkari' | 'rocket' | 'chakri' | 'bijli' | 'mirchi' | 'charkha';
export type TapeK = 'spring' | 'magnet' | 'phataka' | 'kulfi' | 'twin' | 'lens' | 'hopper';
export type GadgetK = 'sutli' | 'anaar' | 'dhuan';
export type ModeK = 'dangal' | 'patang' | 'siege' | 'workshop';
export type CreatureK = 'machhar' | 'chuha' | 'kauwa' | 'haathi';

export interface Launcher {
  name: string;
  blurb: string;
  /** shots in the magazine and spare shots you carry (−1: never runs out) */
  mag: number; spare: number;
  /** trigger pulls a second; a burst fires that many shots per pull */
  rate: number; burst?: number;
  dmg: number; speed: number;
  /** half-angle of the scatter in degrees, shots per trigger pull, seconds a shot flies */
  spread: number; pellets: number; life: number;
  /** share of gravity that pulls the shot down, its radius, and how hard the launcher kicks back */
  grav: number; r: number; kick: number;
  reload: number;
  /** explosion: radius and damage in the middle */
  splash?: [number, number];
  bounce?: number;
  /** seconds to spin up before the first shot */
  spin?: number;
  /** slows you down while you carry it */
  heavy?: boolean;
  /** 'arc' and 'cloud' launchers do not fire ordinary shots */
  kind: 'shot' | 'arc' | 'cloud';
  /** how much further you see while holding it */
  view: number;
  /** the distances the computer players like: too close, best, too far */
  range: [number, number, number];
  /** length from the hand to the muzzle */
  len: number;
  col: string;
  /** crate it comes from: 0 the one you start with, 1 common, 2 special */
  tier: 0 | 1 | 2;
}

export const LAUNCHERS: Record<LauncherK, Launcher> = {
  goti: { name: 'Goti Popper', blurb: 'A trusty marble pistol. Never runs out.', mag: 12, spare: -1, rate: 5.2, dmg: 12, speed: 1000, spread: 1.6, pellets: 1, life: 1.1, grav: 0.16, r: 4, kick: 14, reload: 1.05, kind: 'shot', view: 1, range: [60, 300, 720], len: 26, col: '#2a9d8f', tier: 0 },
  nutbolt: { name: 'Nut-Bolt Sprayer', blurb: 'Empties a hardware shop in three seconds.', mag: 42, spare: 126, rate: 12.5, dmg: 6.4, speed: 1080, spread: 4.2, pellets: 1, life: 0.85, grav: 0.12, r: 3, kick: 9, reload: 1.5, kind: 'shot', view: 1, range: [50, 240, 560], len: 34, col: '#e07a1f', tier: 1 },
  soda: { name: 'Soda Popper', blurb: 'Eight bottle caps at once. Stand close.', mag: 6, spare: 24, rate: 1.35, dmg: 9, speed: 960, spread: 9.5, pellets: 8, life: 0.36, grav: 0.1, r: 3.4, kick: 190, reload: 1.9, kind: 'shot', view: 1, range: [20, 130, 300], len: 36, col: '#3a86b8', tier: 1 },
  stapler: { name: 'Khat-Khat Stapler', blurb: 'Three quick staples per squeeze. Good at any range.', mag: 30, spare: 90, rate: 2.6, burst: 3, dmg: 10.5, speed: 1400, spread: 1.1, pellets: 1, life: 0.95, grav: 0.04, r: 3, kick: 16, reload: 1.6, kind: 'shot', view: 1.08, range: [90, 420, 980], len: 40, col: '#c8553d', tier: 1 },
  pichkari: { name: 'Long Pichkari', blurb: 'One needle of colour, fast and far. Two hits end it.', mag: 5, spare: 15, rate: 0.85, dmg: 64, speed: 2500, spread: 0.12, pellets: 1, life: 0.72, grav: 0, r: 4, kick: 120, reload: 2.2, kind: 'shot', view: 1.5, range: [220, 760, 1700], len: 56, col: '#d62976', tier: 2 },
  rocket: { name: 'Diwali Rocket', blurb: 'Light the fuse and stand back. No, further.', mag: 2, spare: 6, rate: 1.05, dmg: 46, speed: 560, spread: 0.8, pellets: 1, life: 2.6, grav: 0, r: 7, kick: 150, reload: 2.1, splash: [118, 62], kind: 'shot', view: 1.12, range: [170, 420, 980], len: 44, col: '#f2b134', tier: 2 },
  chakri: { name: 'Chakri Slinger', blurb: 'Spinning fireworks that bounce round corners.', mag: 7, spare: 21, rate: 2, dmg: 27, speed: 720, spread: 0.8, pellets: 1, life: 2.4, grav: 0, r: 9, kick: 40, reload: 1.7, bounce: 5, kind: 'shot', view: 1, range: [80, 300, 760], len: 34, col: '#9b5de5', tier: 1 },
  bijli: { name: 'Bijli Coil', blurb: 'Lightning that finds its own way and jumps to a second robot.', mag: 60, spare: 120, rate: 10, dmg: 7, speed: 0, spread: 17, pellets: 1, life: 0, grav: 0, r: 0, kick: 0, reload: 1.8, kind: 'arc', view: 1, range: [20, 170, 270], len: 38, col: '#4cc9f0', tier: 1 },
  mirchi: { name: 'Mirchi Blower', blurb: 'Red chilli powder. Burns, and clogs their steam vents.', mag: 70, spare: 140, rate: 14, dmg: 4.6, speed: 470, spread: 6, pellets: 1, life: 0.52, grav: -0.04, r: 9, kick: 4, reload: 1.9, kind: 'cloud', view: 1, range: [10, 110, 215], len: 36, col: '#c1121f', tier: 1 },
  charkha: { name: 'Charkha Gatling', blurb: 'A spinning wheel that spins bolts. Needs a moment to get going.', mag: 100, spare: 100, rate: 18, dmg: 6.2, speed: 1180, spread: 3.4, pellets: 1, life: 0.95, grav: 0.06, r: 3.2, kick: 16, reload: 2.8, spin: 0.55, heavy: true, kind: 'shot', view: 1.05, range: [80, 330, 780], len: 46, col: '#588157', tier: 2 },
};
export const LK = Object.keys(LAUNCHERS) as LauncherK[];

export interface Tape { name: string; blurb: string; col: string }
/** jugaad: things you tape onto a launcher. One each; every launcher changes in its own way */
export const TAPES: Record<TapeK, Tape> = {
  spring: { name: 'Spring', blurb: 'shots bounce off walls', col: '#adb5bd' },
  magnet: { name: 'Magnet', blurb: 'shots bend towards robots', col: '#d62828' },
  phataka: { name: 'Phataka', blurb: 'every shot goes off with a bang', col: '#f77f00' },
  kulfi: { name: 'Kulfi', blurb: 'shots freeze the joints and slow robots', col: '#90e0ef' },
  twin: { name: 'Double Tape', blurb: 'fires two shots side by side', col: '#6c757d' },
  lens: { name: 'Chashma', blurb: 'spectacles: truer, faster shots and a longer view', col: '#8ecae6' },
  hopper: { name: 'Big Dabba', blurb: 'three quarters more shots and a quicker reload', col: '#e9c46a' },
};
export const TK = Object.keys(TAPES) as TapeK[];

export interface Gadget { name: string; blurb: string; max: number; col: string }
export const GADGETS: Record<GadgetK, Gadget> = {
  sutli: { name: 'Sutli bomb', blurb: 'a ball of string with a fuse', max: 4, col: '#7f5539' },
  anaar: { name: 'Anaar', blurb: 'sticks where it lands and erupts when a rival comes near', max: 3, col: '#ffb703' },
  dhuan: { name: 'Dhuan pot', blurb: 'a cloud of smoke nobody can see through', max: 3, col: '#adb5bd' },
};
export const GK = Object.keys(GADGETS) as GadgetK[];

/** what a robot does a little better than the others */
export interface Trait { text: string; tank?: number; refill?: number; glide?: boolean; reload?: number; hp?: number; run?: number; radar?: number; gadgets?: number; dash?: number }
export interface RobotDef { id: string; name: string; made: string; blurb: string; trait: Trait; paint: number }
export const ROBOTS: RobotDef[] = [
  { id: 'seeti', name: 'Seeti', made: 'pressure cooker', blurb: 'Three whistles and she is off.', trait: { text: 'Steam tank holds 20% more', tank: 1.2 }, paint: 0 },
  { id: 'dabbu', name: 'Dabbu', made: 'tiffin box', blurb: 'Four storeys of lunch, one storey of trouble.', trait: { text: 'Carries one more of every gadget', gadgets: 1 }, paint: 1 },
  { id: 'pankhuri', name: 'Pankhuri', made: 'table fan', blurb: 'Oscillates. Never lands hard.', trait: { text: 'Glides down slowly', glide: true }, paint: 2 },
  { id: 'laltu', name: 'Laltu', made: 'hurricane lantern', blurb: 'Not the brightest. Actually, yes, the brightest.', trait: { text: 'Spots rivals from further away', radar: 1.6 }, paint: 3 },
  { id: 'rani', name: 'Rani', made: 'transistor radio', blurb: 'Plays only her own requests.', trait: { text: 'Runs 12% faster', run: 1.12 }, paint: 4 },
  { id: 'matku', name: 'Matku', made: 'clay water pot', blurb: 'Cool inside. Thick outside.', trait: { text: 'Takes 15% more knocks', hp: 1.15 }, paint: 5 },
  { id: 'ketli', name: 'Ketli', made: 'chai kettle', blurb: 'Always on the boil.', trait: { text: 'Steam comes back 25% faster', refill: 1.25 }, paint: 6 },
  { id: 'silai', name: 'Silai', made: 'sewing machine', blurb: 'A stitch in time.', trait: { text: 'Reloads 20% faster', reload: 0.8 }, paint: 7 },
];

/** paint tins from the workshop: body, trim */
export const PAINTS: { name: string; a: string; b: string }[] = [
  { name: 'Sindoor red', a: '#d7263d', b: '#ffd166' },
  { name: 'Marigold', a: '#f4a300', b: '#7b2d26' },
  { name: 'Peacock', a: '#0f8b8d', b: '#f4d35e' },
  { name: 'Mehendi', a: '#5a8f29', b: '#f7ede2' },
  { name: 'Rani pink', a: '#d81e78', b: '#8be0d4' },
  { name: 'Terracotta', a: '#c8602f', b: '#f2e2c4' },
  { name: 'Enamel blue', a: '#2463b4', b: '#f7f7ff' },
  { name: 'Black and gold', a: '#2b2d42', b: '#e8b923' },
  { name: 'Jamun', a: '#6a2c91', b: '#ffc857' },
  { name: 'Kulfi white', a: '#e9e4d4', b: '#e4572e' },
];
export const TEAM = [{ name: 'Red Yard', col: '#e63946', light: '#ff8a92' }, { name: 'Blue Yard', col: '#2f80ed', light: '#8fc1ff' }];

/** what a crate can hold */
export type Item =
  | { t: 'launcher'; k: LauncherK; tape: TapeK | null; ammo?: number; spare?: number }
  | { t: 'tape'; k: TapeK }
  | { t: 'gadget'; k: GadgetK; n: number }
  | { t: 'oil' } | { t: 'steam' } | { t: 'tawa' };
export const ITEM_NAME: Record<string, string> = { oil: 'Oil can', steam: 'Steam bottle', tawa: 'Iron tawa' };

/** the Night Siege: what comes over the wall */
export interface CreatureDef { name: string; blurb: string; hp: number; r: number; speed: number; dmg: number; pts: number; col: string }
export const CREATURES: Record<CreatureK, CreatureDef> = {
  machhar: { name: 'Machhar', blurb: 'wind-up mosquito: small, quick, stings', hp: 16, r: 12, speed: 215, dmg: 7, pts: 10, col: '#6a994e' },
  chuha: { name: 'Chuha', blurb: 'clockwork rat with a cracker on its back', hp: 14, r: 12, speed: 250, dmg: 30, pts: 15, col: '#8d99ae' },
  kauwa: { name: 'Kauwa', blurb: 'tin crow that drops bolts from above', hp: 44, r: 18, speed: 165, dmg: 14, pts: 30, col: '#343a40' },
  haathi: { name: 'Haathi', blurb: 'an iron elephant with a cannon for a trunk', hp: 900, r: 74, speed: 62, dmg: 26, pts: 400, col: '#8d99ae' },
};
export const CK = Object.keys(CREATURES) as CreatureK[];

export const MODES: Record<ModeK, { name: string; tag: string; text: string }> = {
  dangal: { name: 'Dangal', tag: 'Free-for-all or teams', text: 'Knock the others to pieces. First to the target wins.' },
  patang: { name: 'Catch the Kite', tag: 'Hold it to score', text: 'Grab the golden kite and hang on to it: one point for every second.' },
  siege: { name: 'Night Siege', tag: 'Together against the scrap', text: 'Wind-up mosquitoes, clockwork rats and an iron elephant. Last as many waves as you can.' },
  workshop: { name: 'Workshop', tag: 'Learn to fly', text: 'Ustad shows you the ropes, one step at a time.' },
};

/** the house rules of a match: everything the setup screen can change */
export interface Rules {
  mode: ModeK;
  map: string;
  teams: boolean;
  /** knockouts (or kite seconds) to win, 0 for none; minutes, 0 for none */
  target: number;
  minutes: number;
  gravity: number;
  steam: number;
  damage: number;
  respawn: number;
  crates: number;
  /** the launcher everyone starts with */
  start: LauncherK;
  tapes: boolean;
  /** cricket bats only */
  batsOnly: boolean;
  friendly: boolean;
}
export const RULES: Rules = { mode: 'dangal', map: 'chhat', teams: false, target: 15, minutes: 5, gravity: 1, steam: 1, damage: 1, respawn: 3, crates: 1, start: 'goti', tapes: true, batsOnly: false, friendly: false };

/** computer strength: reaction, aiming error (degrees), turning speed, how well it leads and dodges */
export const SKILL = [
  { react: 0.62, err: 9.5, turn: 4, lead: 0.35, dodge: 0.1, trigger: 0.62, gadget: 0.25, regroup: 25 },
  { react: 0.34, err: 5, turn: 7, lead: 0.75, dodge: 0.4, trigger: 0.82, gadget: 0.55, regroup: 38 },
  { react: 0.18, err: 2.3, turn: 11, lead: 1, dodge: 0.8, trigger: 1, gadget: 0.85, regroup: 45 },
];
