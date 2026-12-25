/** Kismat — a hero who lives alone, and what Fate may do about it. One tick is one line in the diary. No
 *  drawing here; everything is plain data, so a life can be saved, caught up and tested. */
import { BARE, BOSSES, EPIC, FINER, GEAR, LINES, MEDALS, MONSTERS, MOTTOS, NAMES, NEWS, OMENS, PEOPLE, PETNAMES, PETS, QUESTS, RIVALS, SKILLS, SLOTS, THINGS, TOWNS, WONDERS, WORDS } from './text';

export type Slot = (typeof SLOTS)[number];
export type Doing = 'road' | 'fight' | 'rest' | 'town' | 'dead' | 'duel';
export interface Line { t: number; k: 'me' | 'fate' | 'big'; s: string }
export interface Foe { name: string; body: string; hue: number; hp: number; max: number; lv: number; boss: boolean; round: number }
export interface Life {
  v: 1; seed: number; n: number; last: number; born: number; name: string; motto: string; look: number;
  lv: number; xp: number; hp: number; max: number; coins: number; mood: number; trust: number; energy: number;
  kos: number; dir: 1 | -1; doing: Doing; wait: number; goal: number; town: string; rain: number; strong: number; /** when he last left a town */ left: number;
  quest: { s: string; p: number; epic: boolean } | null; foe: Foe | null; bag: string[]; gear: Record<Slot, { s: string; n: number }>; skills: { s: string; n: number }[];
  pet: { kind: string; name: string; lv: number; xp: number; hurt: number } | null; bricks: number; count: Record<string, number>; medals: Record<string, number>; log: Line[]; used: Record<string, number[]>;
}
/** what the picture should show for the last tick; not saved */
export interface Fx { k: 'foe' | 'me' | 'bless' | 'prank' | 'level' | 'dead' | 'back' | 'coins' | 'brick' | 'thing' | 'quest' | 'say' | 'meet' | 'won' | 'heal' | 'pet'; n?: number; s?: string }
export const fx: Fx[] = [];
export const COST = { bless: 25, prank: 25, whisper: 8, wonder: 15, duel: 40, rain: 5 };
export const PACE = 12000, AWAY = 3600;
export const wonder = new Map(WONDERS.map((w) => w.split('|') as [string, string]));

const rnd = (s: Life) => { s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0; let x = s.seed; x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d); x ^= x >>> 12; return (x >>> 0) / 4294967296; };
const int = (s: Life, a: number, b: number) => a + Math.floor(rnd(s) * (b - a + 1)), chance = (s: Life, p: number) => rnd(s) < p, pick = <T>(s: Life, a: readonly T[]) => a[Math.floor(rnd(s) * a.length)];
export const need = (lv: number) => Math.round(25 + 14 * lv ** 1.7);
export const bagSize = (s: Life) => Math.min(24, 8 + Math.floor(s.lv / 2));
const the = (m: string) => (BARE.has(m) || /^(the|sir|old|begum) /i.test(m) || RIVALS.includes(m) ? m : 'the ' + m);
/** today's paper; the same for everybody on the same day */
export function today(day: number) { const r = (n: number, k: number) => { let x = Math.imul(day + 7, 2654435761) ^ Math.imul(k + 1, 1597334677); x ^= x >>> 13; x = Math.imul(x, 1274126177); x ^= x >>> 16; return (x >>> 0) % n; }; const a = r(NEWS.length, 1); return { news: [NEWS[a], NEWS[(a + 1 + r(NEWS.length - 2, 2)) % NEWS.length]], omen: OMENS[r(OMENS.length, 3)], wanted: MONSTERS[r(MONSTERS.length, 4)].split('|')[0], lucky: THINGS[r(THINGS.length, 5)] }; }
export const dayOf = (ms: number) => Math.floor((ms - new Date(ms).getTimezoneOffset() * 60000) / 86400000);

function fill(s: Life, line: string, v: Record<string, string | number>): string {
  const all: Record<string, string | number> = { n: int(s, 2, 99), w: 'my ' + s.gear.weapon.s, t: s.town, p: s.pet?.name ?? 'someone', q: s.quest?.s ?? 'do something', k: pick(s, PEOPLE), m: s.foe ? the(s.foe.name) : 'something', r: s.foe?.name ?? 'someone', i: 'something', s: s.skills.length ? pick(s, s.skills).s : 'a yawn', ...v };
  return line.replace(/%([a-z])/g, (_, k: string, at: number) => { const w = String(all[k] ?? ''); return k !== 'v' && (at === 0 || /[.!?]["”]?\s+["“]?$/.test(line.slice(0, at)) || (at === 1 && line[0] === '"')) ? w.charAt(0).toUpperCase() + w.slice(1) : w; });
}
type Key = Exclude<keyof typeof LINES, 'wonder'>;
/** picks a line that has not been used lately */
function say(s: Life, key: Key, v: Record<string, string | number> = {}, k: Line['k'] = 'me') {
  const of = LINES[key], used = (s.used[key] ??= []); let i = Math.floor(rnd(s) * of.length); for (let q = 0; q < 12 && used.includes(i); q++) i = Math.floor(rnd(s) * of.length);
  used.push(i); if (used.length > Math.floor(of.length * 0.6)) used.shift(); write(s, fill(s, of[i], v), k);
}
function write(s: Life, text: string, k: Line['k'] = 'me') { s.log.push({ t: s.last, k, s: text }); if (s.log.length > 260) s.log.splice(0, s.log.length - 220); }
const add = (s: Life, k: string, n = 1) => { s.count[k] = (s.count[k] ?? 0) + n; }, coins = (s: Life, n: number) => { s.coins = Math.max(0, s.coins + n); if (n > 0) { add(s, 'coins', n); fx.push({ k: 'coins', n }); } };
const mood = (s: Life, d: number) => { s.mood = Math.max(-100, Math.min(100, s.mood + d)); }, heal = (s: Life, n: number) => { const was = s.hp; s.hp = Math.min(s.max, s.hp + Math.round(n)); return s.hp - was; };
const take = (s: Life, thing: string) => { if (s.bag.length < bagSize(s) + 4) { s.bag.push(thing); fx.push({ k: 'thing', s: thing }); } };
const loot = (s: Life) => (chance(s, 0.07) ? pick(s, [...wonder.keys()]) : pick(s, THINGS));

export function birth(name: string, look: number, now: number, seed = (Math.random() * 2 ** 32) >>> 0): Life {
  const s: Life = { v: 1, seed, n: 0, last: now, born: now, name: name.trim().slice(0, 32) || 'Nobody in Particular', motto: '', look, lv: 1, xp: 0, hp: 72, max: 72, coins: 15, mood: 0, trust: 30, energy: 100, kos: 0.5, dir: 1, doing: 'road', wait: 0, goal: -1, town: TOWNS[0][1], rain: 0, strong: 0, left: 0, quest: null, foe: null, bag: [], gear: Object.fromEntries(SLOTS.map((k) => [k, { s: GEAR[k][0], n: 1 }])) as Life['gear'], skills: [], pet: null, bricks: 0, count: {}, medals: {}, log: [], used: {} };
  s.motto = pick(s, MOTTOS); say(s, 'hello'); return s;
}
const HERS = /^(Champa|Munni|Tara|Noor|Meera|Farida|Zoya|Savitri|Gudiya|Imli)/;
/** a name that suits the face */
export const randomName = (look: number) => { const a = NAMES.filter((n) => (look === 1 || look === 4 ? HERS.test(n) : look === 0 || look === 5 ? !HERS.test(n) : true)); return a[Math.floor(Math.random() * a.length)]; };

function gain(s: Life, xp: number) {
  s.xp += Math.round(xp); while (s.xp >= need(s.lv)) { s.xp -= need(s.lv); s.lv++; s.max = 60 + s.lv * 12; s.hp = Math.min(s.max, s.hp + Math.round(s.max * 0.4)); fx.push({ k: 'level', n: s.lv }); say(s, 'level', { n: s.lv }, 'big'); if (s.lv % 3 === 0) { const left = SKILLS.filter((q) => !s.skills.some((k) => k.s === q)); if (left.length && (s.skills.length < 4 || chance(s, 0.5))) { const q = pick(s, left); s.skills.push({ s: q, n: 1 }); say(s, 'learn', { s: q }); } else if (s.skills.length) pick(s, s.skills).n++; } }
}
function meet(s: Life, boss = false, name?: string) {
  const list = boss ? BOSSES : MONSTERS, near = Math.min(list.length, 16 + Math.floor(s.lv * 1.3)), row = name ? list.find((q) => q.startsWith(name + '|'))! : boss ? pick(s, list) : list[Math.floor(rnd(s) * near)], [n, body, hue] = row.split('|'), lv = Math.max(1, s.lv + int(s, -2, 2) + Math.floor(Math.abs(s.kos) / 30) + (boss ? 2 : 0)), max = Math.round((12 + lv * 7) * (boss ? 2.2 : 1));
  s.foe = { name: n, body, hue: +hue, hp: max, max, lv, boss, round: 0 }; s.doing = 'fight'; fx.push({ k: 'meet', s: n }); say(s, boss ? 'meetBoss' : 'meet', {}, boss ? 'big' : 'me');
}
const power = (s: Life) => 4 + s.lv * 1.1 + s.gear.weapon.n * 0.35 + s.gear.charm.n * 0.08, guard = (s: Life) => 1 + s.lv * 0.25 + (s.gear.shield.n + s.gear.head.n + s.gear.body.n + s.gear.hands.n + s.gear.feet.n) * 0.06;
const hurtFoe = (s: Life, n: number) => { n = Math.max(1, Math.round(n)); s.foe!.hp = Math.max(0, s.foe!.hp - n); fx.push({ k: 'foe', n }); return n; }, hurtMe = (s: Life, n: number) => { n = Math.max(1, Math.round(n)); s.hp = Math.max(0, s.hp - n); fx.push({ k: 'me', n }); return n; };
function road(s: Life) { s.doing = 'road'; s.foe = null; s.wait = 0; }
function die(s: Life) { add(s, 'deaths'); say(s, 'dead', {}, 'big'); s.doing = 'dead'; s.hp = 0; s.wait = 26; fx.push({ k: 'dead' }); s.foe = null; s.goal = -1; if (s.pet) s.pet.hurt = Math.max(s.pet.hurt, 10); }
function win(s: Life) {
  const f = s.foe!, duel = s.doing === 'duel', wanted = today(dayOf(s.last)).wanted === f.name, c = Math.round((1 + f.lv * 0.8) * (f.boss ? 8 : duel ? 7 : 1) * (0.7 + rnd(s) * 0.7)); fx.push({ k: 'won' }); coins(s, c);
  if (duel) { add(s, 'duels'); say(s, 'duelWon', { n: c }, 'big'); } else { add(s, 'kills'); if (f.boss) add(s, 'bosses'); say(s, 'won', { n: c }, f.boss ? 'big' : 'me'); }
  if (s.pet && !s.pet.hurt && !duel) { s.pet.xp += 1; if (s.pet.xp >= 12 + s.pet.lv * 8) { s.pet.xp = 0; s.pet.lv++; say(s, 'petLevel'); fx.push({ k: 'pet' }); } }
  if (!duel && (f.boss || chance(s, 0.42))) { const i = loot(s); take(s, i); say(s, 'wonThing', { i }); }
  if (!duel && s.lv >= 4 && (f.boss || wanted || chance(s, 0.07))) { s.bricks++; fx.push({ k: 'brick' }); if (wanted) write(s, `${f.name} was in the paper today: WANTED. The reward is one golden brick.`, 'big'); else say(s, 'brick', {}, 'big'); }
  if (!duel && !s.pet && s.lv >= 3 && chance(s, 0.09)) { const [kind] = pick(s, PETS).split('|'), name = pick(s, PETNAMES); s.pet = { kind, name, lv: 1, xp: 0, hurt: 0 }; say(s, 'petFound', { i: kind }, 'big'); fx.push({ k: 'pet' }); }
  if (s.quest) s.quest.p += int(s, 1, 4); road(s); gain(s, (8 + f.lv * 2) * (f.boss ? 5 : duel ? 3 : wanted ? 2 : 1));
}
function fight(s: Life) {
  const f = s.foe!, duel = s.doing === 'duel'; if (s.hp <= 0) { if (duel) lose(s); else die(s); return; } if (f.hp <= 0) { win(s); return; } f.round++;
  if (!duel && s.hp < s.max * 0.18 && f.hp > f.max * 0.2 && chance(s, 0.4)) { add(s, 'fled'); say(s, 'flee'); road(s); s.kos = Math.max(0, s.kos - 1); return; }
  if (!duel && !f.boss && f.hp < f.max * 0.15 && chance(s, 0.12)) { say(s, 'escaped'); road(s); return; }
  if (f.round % 2) {
    if (s.pet && !s.pet.hurt && !duel && chance(s, 0.18)) { say(s, 'petHit', { n: hurtFoe(s, 2 + s.pet.lv * 1.5 + s.lv * 0.4) }); if (chance(s, 0.05)) { s.pet.hurt = 30; say(s, 'petLost'); } }
    else { const sk = s.skills.length && chance(s, 0.2) ? pick(s, s.skills) : null, n = hurtFoe(s, power(s) * (0.7 + rnd(s) * 0.6) * (sk ? 1.5 + sk.n * 0.12 : 1) * (s.strong > 0 ? 2 : 1)); s.strong = 0; if (sk) say(s, 'skill', { s: sk.s, n }); else say(s, duel ? 'duelHit' : 'hit', { n }); }
    if (f.hp <= 0) return;
  } else { const n = hurtMe(s, Math.max(1, (3 + f.lv * 1.42) * (f.boss ? 1.4 : duel ? 1.44 : 1) * (0.7 + rnd(s) * 0.6) - guard(s) * (duel ? 0.7 : 1))); say(s, duel ? 'duelOw' : 'ow', { n }); if (duel && chance(s, 0.1)) { const h = Math.round(f.max * 0.12); f.hp = Math.min(f.max, f.hp + h); write(s, `A light falls on ${f.name}. Somebody else has a Fate, too. +${h} for the other side.`); } }
}
function lose(s: Life) { say(s, 'duelLost', {}, 'big'); road(s); s.hp = Math.max(1, Math.round(s.max * 0.1)); s.doing = 'rest'; s.wait = 8; }
function nearest(s: Life): number { let b = 0; TOWNS.forEach(([d], i) => { if (Math.abs(d - s.kos) < Math.abs(TOWNS[b][0] - s.kos)) b = i; }); return b; }
function gearUp(s: Life): boolean {
  const k = pick(s, SLOTS), n = Math.max(1, s.lv + int(s, -1, 3)), g = s.gear[k]; if (n <= g.n) return false; const price = Math.round(14 + n * 9); if (s.coins < price) return false; const list = GEAR[k], i = Math.floor(n / 3.2), name = i < list.length ? list[i] : `${FINER[Math.min(FINER.length - 1, Math.floor((i - list.length) / 3))]} ${pick(s, list.slice(Math.floor(list.length / 2)))}`; if (name === g.s) { s.gear[k] = { s: name, n }; s.coins -= price; write(s, `Had my ${name} repaired and sharpened, whether it needed sharpening or not. ${price} coins.`); return true; }
  s.gear[k] = { s: name, n }; s.coins -= price; say(s, 'buy', { i: name, n: price }); return true;
}
function town(s: Life) {
  s.wait--; const lucky = today(dayOf(s.last)).lucky;
  if (s.bag.some((i) => !wonder.has(i))) { let sold = 0, sum = 0, last = ''; for (const i of s.bag.filter((q) => !wonder.has(q)).slice(0, int(s, 2, 5))) { s.bag.splice(s.bag.indexOf(i), 1); const c = Math.round((4 + s.lv) * (0.6 + rnd(s) * 1.2) * (i === lucky ? 6 : 1)); sum += c; sold++; last = i; if (i === lucky) write(s, `The paper was right about ${i}: everyone wants one today. ${c} coins!`, 'big'); } add(s, 'sold', sold); coins(s, sum); if (sold === 1) say(s, 'sell', { i: last, n: sum }); else write(s, fill(s, pick(s, ['Sold %n things in one go, among them %i. %v coins.', 'Emptied half my bag on the counter, %i included. The merchant gave me %v coins to stop.', '%n treasures, %v coins. I will miss %i the most.']), { n: sold, i: last, v: sum })); return; }
  if (s.hp < s.max * 0.75) { const c = Math.min(s.coins, 3 + s.lv * 2); s.coins -= c; heal(s, s.max); say(s, 'heal', { n: c }); fx.push({ k: 'heal' }); return; }
  if (s.bricks > 0) { const n = s.bricks; s.bricks = 0; const was = s.count.bricks ?? 0; add(s, 'bricks', n); if (was < 100 && was + n >= 100) say(s, 'built', {}, 'big'); else say(s, 'build', { n }); return; }
  if (s.wait > 0 && s.coins > 25 && chance(s, 0.75) && (gearUp(s) || gearUp(s) || gearUp(s))) return;
  if (s.wait > 0) { const n = Math.min(s.coins, int(s, 2, 9)); s.coins -= n; say(s, 'tavern', { n }); return; } say(s, 'leave'); road(s); s.goal = -1; s.left = s.n;
}
function travel(s: Life) {
  const go = s.goal >= 0 ? TOWNS[s.goal][0] : -1;
  if (go >= 0) { const d = go - s.kos, st = 1 + rnd(s) * 1.6; add(s, 'kos', Math.min(Math.abs(d), st)); if (Math.abs(d) <= st) { s.kos = go; s.town = TOWNS[s.goal][1]; s.doing = 'town'; s.wait = int(s, 3, 6); add(s, 'towns'); say(s, 'town'); return; } s.kos += Math.sign(d) * st; s.dir = d > 0 ? 1 : -1; if (chance(s, 0.12)) { meet(s); return; } if (chance(s, 0.6)) say(s, 'road'); return; }
  const far = 6 + s.lv * 2.6; if (s.kos > far) s.dir = -1; else if (s.kos < 1) s.dir = 1; else if (chance(s, 0.04)) s.dir = s.dir > 0 ? -1 : 1; const st = 0.25 + rnd(s) * 0.5, was = s.kos; s.kos = Math.max(0, Math.min(125, s.kos + s.dir * st)); add(s, 'kos', st); const by = TOWNS.findIndex(([d]) => d > 0 && (d - was) * (d - s.kos) <= 0); if (by >= 0 && s.n - s.left > 45 && (s.bag.length > 2 || s.hp < s.max * 0.8 || s.coins > 40 + s.lv * 9)) { s.goal = by; s.kos = TOWNS[by][0]; s.town = TOWNS[by][1]; s.doing = 'town'; s.wait = int(s, 4, 7); add(s, 'towns'); say(s, 'town'); return; }
  if (s.hp < s.max * 0.35) { say(s, 'tired'); s.doing = 'rest'; s.wait = 14; add(s, 'naps'); return; }
  const odd = s.bag.filter((i) => wonder.has(i)); if (odd.length > 5) { const i = s.bag.indexOf(odd[0]); s.energy += COST.wonder; write(s, `I could not wait any longer. If nobody tells me what ${odd[0]} is for, I will find out myself.`); if (!useWonder(s, i)) s.bag.splice(i, 1); return; }
  if (s.bag.length >= bagSize(s)) { s.goal = nearest(s); say(s, 'toTown', { t: TOWNS[s.goal][1] }); return; }
  if (!s.quest) { const epic = s.lv >= 10 && chance(s, 0.12); s.quest = { s: pick(s, epic ? EPIC : QUESTS), p: 0, epic }; say(s, 'questNew', {}, 'big'); return; }
  if (s.quest.p >= 100) { const n = Math.round((20 + s.lv * 8) * (s.quest.epic ? 4 : 1)); coins(s, n); add(s, 'quests'); say(s, 'questDone', { n }, 'big'); fx.push({ k: 'quest' }); const e = s.quest.epic; s.quest = null; s.energy = Math.min(100, s.energy + 10); gain(s, need(s.lv) * (e ? 0.5 : 0.16)); return; }
  const r = rnd(s); if (r < 0.2) { meet(s); return; } if (s.lv >= 6 && r < 0.209) { meet(s, true); return; } if (s.lv >= 3 && r < 0.219) { rival(s); return; }
  if (r < 0.29) { const i = loot(s); take(s, i); say(s, 'find', { i }); return; } if (r < 0.34) { const n = int(s, 1, 4 + s.lv * 2); coins(s, n); say(s, 'coins', { n }); return; }
  if (r < 0.66) { const e = s.quest.epic ? 0.3 : 1; s.quest.p = Math.min(100, s.quest.p + Math.max(1, Math.round(int(s, 4, 13) * e))); say(s, 'quest', { n: int(s, 3, 14) }); return; }
  if (s.pet && !s.pet.hurt && r < 0.73) { say(s, 'pet'); return; } const h = new Date(s.last).getHours(); if (s.rain > 0 && chance(s, 0.6)) say(s, 'rain'); else if ((h >= 20 || h < 5) && chance(s, 0.4)) say(s, 'night'); else if (Math.abs(s.mood) > 25 && chance(s, 0.35)) say(s, s.mood > 0 ? 'kind' : 'grim'); else if (chance(s, 0.75)) say(s, 'road');
}
function rival(s: Life) { const lv = Math.max(1, s.lv + int(s, -1, 1)), max = 60 + lv * 12; s.foe = { name: pick(s, RIVALS), body: 'hero', hue: int(s, 0, 359), hp: max, max, lv, boss: false, round: 0 }; s.foe.hp = s.foe.max = Math.round(max * 0.85); s.hp = Math.max(s.hp, Math.round(s.max * 0.7)); s.doing = 'duel'; fx.push({ k: 'meet', s: s.foe.name }); say(s, 'duelStart', {}, 'big'); }

/** one step of the life */
export function tick(s: Life, now = Date.now()) {
  s.n++; s.last = now; s.energy = Math.min(100, s.energy + 0.4); if (s.rain > 0) s.rain--; else if (chance(s, 0.004)) s.rain = int(s, 20, 60); if (s.pet?.hurt) s.pet.hurt--; if (s.n % 9 === 0) s.mood += s.mood > 0 ? -1 : s.mood < 0 ? 1 : 0;
  if (s.doing === 'fight' || s.doing === 'duel') fight(s); else if (s.doing === 'town') town(s); else if (s.doing === 'dead') { if (--s.wait <= 0) { say(s, 'back', {}, 'big'); s.hp = Math.round(s.max * 0.5); s.coins -= Math.round(s.coins * 0.2); road(s); fx.push({ k: 'back' }); } else if (chance(s, 0.3)) say(s, 'ghost'); }
  else if (s.doing === 'rest') { heal(s, s.max * 0.075 + 1); if (chance(s, 0.55)) say(s, 'rest'); if (--s.wait <= 0 || s.hp >= s.max * 0.92) road(s); } else travel(s);
  for (const [name, k, steps] of MEDALS) { const had = s.medals[name] ?? 0; if (had < 3 && (s.count[k] ?? 0) >= steps[had]) { s.medals[name] = had + 1; write(s, `Medal: ${name}, ${['bronze', 'silver', 'gold'][had]}.`, 'big'); } }
}
/** the time since the last visit, lived through quickly */
export function catchUp(s: Life, now: number, pace = PACE) {
  const n = Math.min(AWAY, Math.floor(Math.max(0, now - s.last) / pace)), from = now - n * pace, was = { lv: s.lv, coins: s.count.coins ?? 0, kills: s.count.kills ?? 0, quests: s.count.quests ?? 0, deaths: s.count.deaths ?? 0, bricks: s.count.bricks ?? 0 }; for (let i = 1; i <= n; i++) tick(s, from + i * pace); fx.length = 0; if (!n) s.last = Math.min(s.last, now);
  return { n, lv: s.lv - was.lv, coins: (s.count.coins ?? 0) - was.coins, kills: (s.count.kills ?? 0) - was.kills, quests: (s.count.quests ?? 0) - was.quests, deaths: (s.count.deaths ?? 0) - was.deaths, bricks: (s.count.bricks ?? 0) - was.bricks };
}

// ------------------------------------------------------------------ what Fate can do
const pay = (s: Life, n: number) => { if (s.energy < n) return false; s.energy -= n; return true; };
export function bless(s: Life): boolean {
  if (s.doing === 'dead') return revive(s); if (!pay(s, COST.bless)) return false; mood(s, 12); s.trust = Math.min(100, s.trust + 3); fx.push({ k: 'bless' });
  if (s.foe) { const n = heal(s, s.max * 0.16 + 6); if (n < 4) s.strong = 1; say(s, 'blessFight', { n: Math.max(n, 1) }, 'fate'); } else { heal(s, s.max * 0.4); say(s, 'bless', {}, 'fate'); } return true;
}
export function prank(s: Life): boolean {
  if (s.doing === 'dead' || !pay(s, COST.prank)) return false; mood(s, -12); s.trust = Math.max(0, s.trust - 1); fx.push({ k: 'prank' });
  if (s.foe) { if (chance(s, 0.7)) say(s, 'prankFight', { n: hurtFoe(s, s.foe.max * 0.2 + s.lv * 1.5) }, 'fate'); else say(s, 'prankMiss', { n: hurtMe(s, Math.min(s.hp - 1, s.max * 0.07 + 1)) }, 'fate'); } else { s.hp = Math.max(1, s.hp - Math.round(s.max * 0.04)); if (s.lv >= 4 && chance(s, 0.12)) { s.bricks++; fx.push({ k: 'brick' }); say(s, 'brick', {}, 'fate'); } else say(s, 'prank', {}, 'fate'); } return true;
}
export function revive(s: Life): boolean { if (s.doing !== 'dead') return false; s.hp = Math.round(s.max * 0.7); road(s); s.trust = Math.min(100, s.trust + 6); mood(s, 6); say(s, 'revived', {}, 'big'); fx.push({ k: 'back' }); return true; }
export function weather(s: Life): boolean { if (!pay(s, COST.rain)) return false; s.rain = s.rain > 0 ? 0 : 45; if (s.rain) say(s, 'rain', {}, 'fate'); else write(s, 'The rain stopped in the middle of a drop. I looked up. The sky looked away.', 'fate'); return true; }
export function challenge(s: Life): boolean { if (s.foe || s.doing === 'dead' || s.energy < COST.duel) return false; pay(s, COST.duel); s.goal = -1; rival(s); return true; }
export function whisper(s: Life, text: string): boolean {
  const v = text.trim().replace(/\s+/g, ' ').slice(0, 60); if (!v || s.doing === 'dead' || !pay(s, COST.whisper)) return false; fx.push({ k: 'say', s: v }); const low = ' ' + v.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ') + ' ', say2 = (k: Key, o: Record<string, string | number> = {}) => { add(s, 'heard'); s.trust = Math.min(100, s.trust + 1); say(s, k, { v, ...o }, 'fate'); return true; };
  const act = WORDS.find(([, w]) => w.some((q) => low.includes(' ' + q + ' ')))?.[0]; if (!act || !chance(s, 0.5 + s.trust / 220)) { say(s, chance(s, 0.86) ? 'hear' : 'hearNot', { v }, 'fate'); return true; }
  const calm = !s.foe && s.doing !== 'town'; switch (act) {
    case 'hit': if (s.foe) return say2('obeyHit', { n: hurtFoe(s, power(s) * 1.7) }); break; case 'run': if (s.doing === 'fight') { say2('obeyRun'); road(s); return true; } break;
    case 'heal': if (!s.foe) { const n = heal(s, s.max * 0.22); if (n > 0) { fx.push({ k: 'heal' }); return say2('obeyHeal', { n }); } } break;
    case 'dig': if (calm) { const r = rnd(s); if (s.lv >= 6 && r < 0.12) { say2('obeyDigBoss'); meet(s, true); return true; } if (r < 0.45) { const i = loot(s); take(s, i); const w = LINES.obeyDig[0]; add(s, 'heard'); write(s, fill(s, w, { v, i }), 'fate'); return true; } if (r < 0.8) { const n = int(s, 3, 8 + s.lv * 3); coins(s, n); add(s, 'heard'); write(s, fill(s, LINES.obeyDig[1], { v, n }), 'fate'); return true; } return say2('obeyDigNothing'); } break;
    case 'town': if (calm) { s.doing = 'road'; s.goal = nearest(s); return say2('obeyTown', { t: TOWNS[s.goal][1] }); } break; case 'drop': if (s.quest && calm) { say2('obeyDrop'); s.quest = null; return true; } break;
    case 'quest': if (s.quest && calm) { s.quest.p = Math.min(100, s.quest.p + int(s, 8, 15)); return say2('obeyQuest'); } break; case 'brick': if (calm && s.lv >= 4 && chance(s, 0.35)) { s.bricks++; fx.push({ k: 'brick' }); return say2('obeyBrick'); } break;
    case 'sing': if (calm) { const n = int(s, 1, 5 + s.lv); coins(s, n); return say2('obeySing', { n }); } break;
  } say(s, 'hear', { v }, 'fate'); return true;
}
export function useWonder(s: Life, i: number): boolean {
  const thing = s.bag[i], e = wonder.get(thing); if (!e || s.doing === 'dead' || (s.foe && (e === 'town' || e === 'boss' || e === 'pet')) || !pay(s, COST.wonder)) return false; s.bag.splice(i, 1); const v: Record<string, string | number> = { i: thing };
  switch (e) { case 'heal': heal(s, s.max); fx.push({ k: 'heal' }); break; case 'bang': if (s.foe) hurtFoe(s, s.foe.max * 0.55); break; case 'brick': s.bricks++; fx.push({ k: 'brick' }); break; case 'town': s.goal = nearest(s); s.kos = TOWNS[s.goal][0]; s.town = v.t = TOWNS[s.goal][1]; s.doing = 'town'; s.wait = 5; break; case 'xp': break; case 'coins': v.n = 30 + s.lv * 12; coins(s, v.n); break; case 'feast': heal(s, s.max); s.strong = 1; fx.push({ k: 'heal' }); break; case 'quest': if (s.quest) s.quest.p = Math.min(100, s.quest.p + 45); break; }
  write(s, fill(s, LINES.wonder[e], v), 'fate'); if (e === 'xp') gain(s, need(s.lv) * 0.35); if (e === 'boss') meet(s, true); if (e === 'pet') { if (!s.pet) { const [kind] = pick(s, PETS).split('|'); s.pet = { kind, name: pick(s, PETNAMES), lv: 1, xp: 0, hurt: 0 }; say(s, 'petFound', { i: kind }, 'big'); } else { s.pet.lv++; s.pet.hurt = 0; say(s, 'petLevel'); } fx.push({ k: 'pet' }); } return true;
}
/** checks a saved life; anything broken gives null */
export function sane(q: any): Life | null { return q && q.v === 1 && typeof q.name === 'string' && Array.isArray(q.log) && Array.isArray(q.bag) && q.gear?.weapon && Number.isFinite(q.hp) && Number.isFinite(q.last) && Number.isFinite(q.seed) && q.lv >= 1 ? (q as Life) : null; }
export const moodWord = (m: number) => (m > 70 ? 'saintly' : m > 35 ? 'good-hearted' : m > 10 ? 'friendly' : m >= -10 ? 'undecided' : m >= -35 ? 'cross' : m >= -70 ? 'thorny' : 'a menace');
export const doingWord = (s: Life) => (s.doing === 'fight' ? `fighting ${the(s.foe!.name)}` : s.doing === 'duel' ? `in a duel with ${s.foe!.name}` : s.doing === 'town' ? `in ${s.town}` : s.doing === 'rest' ? 'resting' : s.doing === 'dead' ? 'dead, for now' : s.goal >= 0 ? `on the way to ${TOWNS[s.goal][1]}` : 'on the road');
