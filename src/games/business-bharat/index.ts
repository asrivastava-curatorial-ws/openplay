/** Business Bharat — the property-trading board game, set across India. Roll round a board of 40
 *  squares buying cities, railway stations and utility boards, charge rent, collect whole colour
 *  groups to build houses and hotels, and drive everyone else bankrupt. Chance and Treasury cards,
 *  jail, mortgages and offers to buy other players' properties are all there. Play money only. */
import type { Action, Level, TurnGame } from '../../core/types';
import { C, type Item } from '../../core/scene';
import { R } from '../../core/rng';
import { youVerbs } from '../../core/util';

// ------------------------------------------------------------------ the board
type K = 'start' | 'prop' | 'rail' | 'util' | 'tax' | 'chance' | 'treasury' | 'jail' | 'rest' | 'gojail';
export interface Sq { k: K; name: string; price: number; set: number; tax: number }
const SETS = ['#8d5a3b', '#7dd3fc', '#f472b6', '#fb923c', '#ef4444', '#facc15', '#22c55e', '#2563eb'];
const HOUSE = [500, 500, 1000, 1000, 1500, 1500, 2000, 2000];
const sq = (k: K, name: string, price = 0, set = -1, tax = 0): Sq => ({ k, name, price, set, tax });
export const BOARD: Sq[] = [
  sq('start', 'Start'), sq('prop', 'Shillong', 600, 0), sq('treasury', 'Treasury'), sq('prop', 'Gangtok', 700, 0), sq('tax', 'Income Tax', 0, -1, 2000),
  sq('rail', 'Howrah Station', 2000), sq('prop', 'Bhopal', 1000, 1), sq('chance', 'Chance'), sq('prop', 'Indore', 1000, 1), sq('prop', 'Nagpur', 1200, 1),
  sq('jail', 'Jail'), sq('prop', 'Lucknow', 1400, 2), sq('util', 'Electricity Board', 1500), sq('prop', 'Kanpur', 1400, 2), sq('prop', 'Patna', 1600, 2),
  sq('rail', 'Chennai Central', 2000), sq('prop', 'Jaipur', 1800, 3), sq('treasury', 'Treasury'), sq('prop', 'Udaipur', 1800, 3), sq('prop', 'Jodhpur', 2000, 3),
  sq('rest', 'Rest House'), sq('prop', 'Kochi', 2200, 4), sq('chance', 'Chance'), sq('prop', 'Madurai', 2200, 4), sq('prop', 'Mysuru', 2400, 4),
  sq('rail', 'New Delhi Station', 2000), sq('prop', 'Ahmedabad', 2600, 5), sq('prop', 'Pune', 2600, 5), sq('util', 'Water Board', 1500), sq('prop', 'Kolkata', 2800, 5),
  sq('gojail', 'Go to Jail'), sq('prop', 'Hyderabad', 3000, 6), sq('prop', 'Chennai', 3000, 6), sq('treasury', 'Treasury'), sq('prop', 'Bengaluru', 3200, 6),
  sq('rail', 'Mumbai CST', 2000), sq('chance', 'Chance'), sq('prop', 'Delhi', 3500, 7), sq('tax', 'Wealth Tax', 0, -1, 1000), sq('prop', 'Mumbai', 4000, 7),
];
const START_PAY = 2000, FINE = 500;
/** rent for a city: doubled for a whole unbuilt group; houses multiply it */
const MULT = [1, 5, 14, 40, 55, 70];
const baseRent = (p: number) => Math.max(20, Math.round((p * 0.065) / 10) * 10);
export const cityRent = (pos: number, houses: number, full: boolean) => baseRent(BOARD[pos].price) * (houses ? MULT[houses] : full ? 2 : 1);

type Card = [string, { to?: number; near?: 'rail' | 'util'; back?: number; jail?: boolean; card?: boolean; cash?: number; each?: number; repair?: [number, number] }];
const CHANCE: Card[] = [
  ['Advance to Start and collect ₹2,000.', { to: 0 }], ['Take a trip to Mumbai.', { to: 39 }], ['Advance to Bengaluru. Collect ₹2,000 if you pass Start.', { to: 34 }],
  ['Advance to Jaipur. Collect ₹2,000 if you pass Start.', { to: 16 }], ['Advance to the nearest railway station and pay its owner double rent.', { near: 'rail' }],
  ['Advance to the nearest railway station and pay its owner double rent.', { near: 'rail' }], ['Advance to the nearest utility board. If it is owned, pay ten times the dice.', { near: 'util' }],
  ['Go back three spaces.', { back: 3 }], ['Go to Jail. Do not pass Start.', { jail: true }], ['Get out of Jail free. Keep this card until you need it.', { card: true }],
  ['Your fixed deposit matures. Collect ₹1,500.', { cash: 1500 }], ['The bank pays you a dividend of ₹500.', { cash: 500 }], ['Pay a speeding fine of ₹150.', { cash: -150 }],
  ['Repairs: pay ₹250 for each house and ₹1,000 for each hotel.', { repair: [250, 1000] }], ['You are elected chairperson. Pay each player ₹500.', { each: -500 }],
  ['Take the train from New Delhi Station. Collect ₹2,000 if you pass Start.', { to: 25 }],
];
const TREASURY: Card[] = [
  ['Advance to Start and collect ₹2,000.', { to: 0 }], ['Bank error in your favour. Collect ₹2,000.', { cash: 2000 }], ["Doctor's fee. Pay ₹500.", { cash: -500 }],
  ['From the sale of shares you get ₹500.', { cash: 500 }], ['Get out of Jail free. Keep this card until you need it.', { card: true }], ['Go to Jail. Do not pass Start.', { jail: true }],
  ['Diwali bonus! Collect ₹1,000.', { cash: 1000 }], ['Income tax refund. Collect ₹200.', { cash: 200 }], ['It is your birthday. Collect ₹100 from every player.', { each: 100 }],
  ['Your life insurance matures. Collect ₹1,000.', { cash: 1000 }], ['Pay hospital fees of ₹1,000.', { cash: -1000 }], ['Pay school fees of ₹500.', { cash: -500 }],
  ['Receive a consultancy fee of ₹250.', { cash: 250 }], ['Road repairs: pay ₹400 for each house and ₹1,150 for each hotel.', { repair: [400, 1150] }],
  ['You won second prize in a rangoli contest. Collect ₹100.', { cash: 100 }], ['You inherit ₹1,000.', { cash: 1000 }],
];

// ------------------------------------------------------------------ state
interface Pl { cash: number; pos: number; jail: number; cards: number; out: boolean }
export interface S {
  n: number; pl: Pl[]; own: number[]; houses: number[]; mort: boolean[]; turn: number; doubles: number; rs: number; dice: [number, number];
  phase: 'roll' | 'buy' | 'end' | 'debt' | 'offer' | 'over'; debt: { to: number; amt: number; then: 'roll' | 'end' } | null;
  offer: { from: number; to: number; pos: number; price: number; back: 'roll' | 'end' } | null; chance: number[]; treasury: number[]; ci: number; ti: number; again: boolean;
  round: number; maxRounds: number; msg: string; card: string; offered: boolean; first: number;
}
const roll = (s: S) => { s.rs = (s.rs * 1103515245 + 12345) >>> 0; return 1 + ((s.rs >>> 16) % 6); };
const shuffled = (s: S, n: number) => { const a = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { s.rs = (s.rs * 1103515245 + 12345) >>> 0; const j = (s.rs >>> 16) % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const groupOf = (set: number) => BOARD.map((q, i) => (q.set === set ? i : -1)).filter((i) => i >= 0);
export const fullSet = (s: S, pos: number) => { const set = BOARD[pos].set; return set >= 0 && groupOf(set).every((j) => s.own[j] === s.own[pos]); };
const countOwned = (s: S, owner: number, k: K) => BOARD.filter((q, i) => q.k === k && s.own[i] === owner).length;
export function rentOf(s: S, pos: number, diceSum: number, double = false) {
  const q = BOARD[pos], owner = s.own[pos];
  if (owner < 0 || s.mort[pos]) return 0;
  if (q.k === 'prop') return cityRent(pos, s.houses[pos], fullSet(s, pos) && groupOf(q.set).every((j) => !s.mort[j]));
  if (q.k === 'rail') return 250 * 2 ** (countOwned(s, owner, 'rail') - 1) * (double ? 2 : 1);
  if (q.k === 'util') return diceSum * (double || countOwned(s, owner, 'util') === 2 ? 100 : 40);
  return 0;
}
export const worth = (s: S, i: number) => s.pl[i].cash + BOARD.reduce((n, q, j) => n + (s.own[j] === i ? (s.mort[j] ? q.price / 2 : q.price) + (q.set >= 0 ? s.houses[j] * HOUSE[q.set] : 0) : 0), 0);
const fmt = (n: number) => '₹' + n.toLocaleString('en-IN');

function say(s: S, m: string) { s.msg = m; }
/** take money from a player; if they cannot pay they must raise it or go bankrupt */
function charge(s: S, i: number, to: number, amt: number, then: 'roll' | 'end') {
  if (amt <= 0) return true;
  if (s.pl[i].cash >= amt) { s.pl[i].cash -= amt; if (to >= 0) s.pl[to].cash += amt; return true; }
  s.debt = { to, amt, then }; s.phase = 'debt';
  return false;
}
function goJail(s: S, i: number) { s.pl[i].pos = 10; s.pl[i].jail = 1; s.doubles = 0; }
function moveTo(s: S, i: number, to: number, passStart = true) {
  if (passStart && to < s.pl[i].pos) { s.pl[i].cash += START_PAY; }
  s.pl[i].pos = to;
}
/** what happens on the square a player lands on */
function land(s: S, i: number, sum: number, again: boolean, doubleRent = false) {
  const p = s.pl[i], pos = p.pos, q = BOARD[pos], then = again ? 'roll' : 'end';
  s.phase = then;
  if (q.k === 'prop' || q.k === 'rail' || q.k === 'util') {
    const owner = s.own[pos];
    if (owner < 0) { if (p.cash >= q.price) s.phase = 'buy'; say(s, `P${i + 1} lands on ${q.name} (${fmt(q.price)})`); return; }
    if (owner !== i) { const rent = rentOf(s, pos, sum, doubleRent); if (rent) { say(s, `P${i + 1} pays ${fmt(rent)} rent to P${owner + 1} for ${q.name}`); charge(s, i, owner, rent, then); } else say(s, `${q.name} is mortgaged — no rent`); return; }
    say(s, `P${i + 1} is at their own ${q.name}`); return;
  }
  if (q.k === 'tax') { say(s, `P${i + 1} pays ${q.name} ${fmt(q.tax)}`); charge(s, i, -1, q.tax, then); return; }
  if (q.k === 'gojail') { goJail(s, i); s.phase = 'end'; say(s, `P${i + 1} goes to Jail`); return; }
  if (q.k === 'chance' || q.k === 'treasury') {
    const chance = q.k === 'chance', deck = chance ? CHANCE : TREASURY;
    const idx = chance ? s.chance[s.ci++ % 16] : s.treasury[s.ti++ % 16], [text, fx] = deck[idx];
    s.card = `${chance ? 'Chance' : 'Treasury'}: ${text}`; say(s, `P${i + 1} draws ${s.card}`);
    if (fx.to !== undefined) { moveTo(s, i, fx.to); land(s, i, sum, again); return; }
    if (fx.near) { let j = (pos + 1) % 40; while (BOARD[j].k !== fx.near) j = (j + 1) % 40; moveTo(s, i, j); land(s, i, fx.near === 'util' ? roll(s) + roll(s) : sum, again, true); return; }
    if (fx.back) { p.pos = (pos + 37) % 40; land(s, i, sum, again); return; }
    if (fx.jail) { goJail(s, i); s.phase = 'end'; return; }
    if (fx.card) { p.cards++; return; }
    if (fx.cash) { if (fx.cash > 0) p.cash += fx.cash; else charge(s, i, -1, -fx.cash, then); return; }
    if (fx.each) {
      const others = s.pl.map((o, j) => (j !== i && !o.out ? j : -1)).filter((j) => j >= 0);
      if (fx.each > 0) for (const j of others) { const a = Math.min(fx.each, s.pl[j].cash); s.pl[j].cash -= a; p.cash += a; }
      else charge(s, i, -1, -fx.each * others.length, then) && others.forEach((j) => (s.pl[j].cash += -fx.each!));
      return;
    }
    if (fx.repair) { const [h, ho] = fx.repair; const cost = BOARD.reduce((n, _, j) => n + (s.own[j] === i ? (s.houses[j] === 5 ? ho : s.houses[j] * h) : 0), 0); charge(s, i, -1, cost, then); return; }
  }
}
function bankrupt(s: S, i: number) {
  const to = s.debt?.to ?? -1;
  for (let j = 0; j < 40; j++) if (s.own[j] === i) {
    if (to >= 0) { s.own[j] = to; s.houses[j] = 0; }
    else { s.own[j] = -1; s.houses[j] = 0; s.mort[j] = false; }
  }
  if (to >= 0) s.pl[to].cash += s.pl[i].cash;
  s.pl[i].cash = 0; s.pl[i].out = true; s.debt = null;
  say(s, `P${i + 1} is bankrupt${to >= 0 ? ` — everything goes to P${to + 1}` : ''}`);
  if (s.pl.filter((p) => !p.out).length <= 1) { s.phase = 'over'; return; }
  endTurn(s);
}
function endTurn(s: S) {
  s.doubles = 0; s.offered = false; s.card = '';
  let j = s.turn;
  do { j = (j + 1) % s.n; if (j === s.first) s.round++; } while (s.pl[j].out);
  s.turn = j; s.phase = 'roll';
  if (s.maxRounds && s.round > s.maxRounds) s.phase = 'over';
}
function doRoll(s: S, i: number) {
  const a = roll(s), b = roll(s), p = s.pl[i], dbl = a === b;
  s.dice = [a, b]; s.card = ''; s.again = false;
  if (p.jail) {
    if (dbl) { p.jail = 0; say(s, `P${i + 1} rolls a double and leaves Jail`); moveTo(s, i, (p.pos + a + b) % 40); land(s, i, a + b, false); return; }
    if (p.jail >= 3) { p.jail = 0; say(s, `P${i + 1} pays the ${fmt(FINE)} fine after three turns`); if (!charge(s, i, -1, FINE, 'end')) return; moveTo(s, i, (p.pos + a + b) % 40); land(s, i, a + b, false); return; }
    p.jail++; s.phase = 'end'; say(s, `P${i + 1} stays in Jail (rolled ${a} and ${b})`); return;
  }
  if (!dbl) s.doubles = 0;
  s.again = dbl;
  if (dbl && ++s.doubles === 3) { goJail(s, i); s.again = false; s.phase = 'end'; say(s, `P${i + 1} rolls three doubles in a row — off to Jail`); return; }
  const to = (p.pos + a + b) % 40;
  moveTo(s, i, to);
  land(s, i, a + b, dbl);
}

// ------------------------------------------------------------------ actions
const canBuild = (s: S, i: number, j: number) => {
  const q = BOARD[j];
  if (q.k !== 'prop' || s.own[j] !== i || !fullSet(s, j) || s.houses[j] >= 5 || s.pl[i].cash < HOUSE[q.set]) return false;
  const g = groupOf(q.set);
  return g.every((x) => !s.mort[x]) && s.houses[j] <= Math.min(...g.map((x) => s.houses[x]));
};
const canSell = (s: S, i: number, j: number) => s.own[j] === i && s.houses[j] > 0 && s.houses[j] >= Math.max(...groupOf(BOARD[j].set).map((x) => s.houses[x]));
const canMortgage = (s: S, i: number, j: number) => s.own[j] === i && !s.mort[j] && (BOARD[j].set < 0 || groupOf(BOARD[j].set).every((x) => s.houses[x] === 0));
const unmortgageCost = (j: number) => Math.round((BOARD[j].price / 2) * 1.1 / 10) * 10;
const tradeable = (s: S, j: number) => s.own[j] >= 0 && (BOARD[j].set < 0 || groupOf(BOARD[j].set).every((x) => s.houses[x] === 0));
function manage(s: S, i: number, debt: boolean): Action[] {
  const out: Action[] = [];
  for (let j = 0; j < 40; j++) {
    const q = BOARD[j];
    if (!debt && canBuild(s, i, j)) out.push({ k: 'build', pos: j, path: ['t' + j, '@build'], label: `Build on ${q.name} (${fmt(HOUSE[q.set])})` });
    if (canSell(s, i, j)) out.push({ k: 'sell', pos: j, path: ['t' + j, '@sell'], label: `Sell a ${s.houses[j] === 5 ? 'hotel' : 'house'} (+${fmt(HOUSE[q.set] / 2)})` });
    if (canMortgage(s, i, j)) out.push({ k: 'mortgage', pos: j, path: ['t' + j, '@mortgage'], label: `Mortgage ${q.name} (+${fmt(q.price / 2)})` });
    if (!debt && s.own[j] === i && s.mort[j] && s.pl[i].cash >= unmortgageCost(j)) out.push({ k: 'unmortgage', pos: j, path: ['t' + j, '@unmortgage'], label: `Pay off mortgage (${fmt(unmortgageCost(j))})` });
    if (!debt && !s.offered && s.own[j] >= 0 && s.own[j] !== i && !s.pl[s.own[j]].out && tradeable(s, j))
      [1, 1.5, 2].forEach((m, k) => { const price = Math.round((q.price * m) / 100) * 100; if (s.pl[i].cash >= price) out.push({ k: 'offer', pos: j, price, path: ['t' + j, '@o' + k], label: `Offer ${fmt(price)} for ${q.name}` }); });
  }
  return out;
}
function legal(s: S, i: number): Action[] {
  if (s.phase === 'offer') return s.offer && s.offer.to === i ? [{ k: 'accept', path: ['@accept'], label: `Sell for ${fmt(s.offer.price)}` }, { k: 'decline', path: ['@decline'], label: 'Decline' }] : [];
  if (i !== s.turn || s.phase === 'over') return [];
  const p = s.pl[i];
  if (s.phase === 'debt') {
    const out = manage(s, i, true);
    if (p.cash >= s.debt!.amt) out.unshift({ k: 'pay', path: ['@pay'], label: `Pay ${fmt(s.debt!.amt)}` });
    else out.push({ k: 'bankrupt', path: ['@bankrupt'], label: 'Declare bankruptcy' });
    return out;
  }
  if (s.phase === 'buy') { const q = BOARD[p.pos]; return [{ k: 'buy', path: ['@buy'], label: `Buy ${q.name} for ${fmt(q.price)}` }, { k: 'skip', path: ['@skip'], label: "Don't buy" }]; }
  const out: Action[] = [];
  if (s.phase === 'roll') {
    out.push({ k: 'roll', path: ['@roll'], label: p.jail ? 'Roll for a double' : 'Roll dice' });
    if (p.jail && p.cash >= FINE) out.push({ k: 'fine', path: ['@fine'], label: `Pay ${fmt(FINE)} fine` });
    if (p.jail && p.cards) out.push({ k: 'card', path: ['@card'], label: 'Use Get-out-of-Jail card' });
  } else out.push({ k: 'end', path: ['@end'], label: 'End turn' });
  return [...out, ...manage(s, i, false)];
}
function apply(s0: S, a: Action, i: number): S {
  const s: S = structuredClone(s0), p = s.pl[i];
  switch (a.k) {
    case 'roll': doRoll(s, i); break;
    case 'fine': p.cash -= FINE; p.jail = 0; say(s, `P${i + 1} pays the fine and leaves Jail`); break;
    case 'card': p.cards--; p.jail = 0; say(s, `P${i + 1} uses a Get-out-of-Jail card`); break;
    case 'buy': { const q = BOARD[p.pos]; p.cash -= q.price; s.own[p.pos] = i; say(s, `P${i + 1} buys ${q.name}`); s.phase = s.again && !p.jail ? 'roll' : 'end'; break; }
    case 'skip': s.phase = s.again && !p.jail ? 'roll' : 'end'; say(s, `P${i + 1} does not buy ${BOARD[p.pos].name}`); break;
    case 'end': endTurn(s); break;
    case 'build': p.cash -= HOUSE[BOARD[a.pos].set]; s.houses[a.pos]++; say(s, `P${i + 1} builds a ${s.houses[a.pos] === 5 ? 'hotel' : 'house'} on ${BOARD[a.pos].name}`); break;
    case 'sell': s.houses[a.pos]--; p.cash += HOUSE[BOARD[a.pos].set] / 2; say(s, `P${i + 1} sells a building on ${BOARD[a.pos].name}`); break;
    case 'mortgage': s.mort[a.pos] = true; p.cash += BOARD[a.pos].price / 2; say(s, `P${i + 1} mortgages ${BOARD[a.pos].name}`); break;
    case 'unmortgage': s.mort[a.pos] = false; p.cash -= unmortgageCost(a.pos); say(s, `P${i + 1} pays off the mortgage on ${BOARD[a.pos].name}`); break;
    case 'pay': { const d = s.debt!; p.cash -= d.amt; if (d.to >= 0) s.pl[d.to].cash += d.amt; s.debt = null; s.phase = d.then; break; }
    case 'bankrupt': bankrupt(s, i); break;
    case 'offer': s.offer = { from: i, to: s.own[a.pos], pos: a.pos, price: a.price, back: s.phase === 'roll' ? 'roll' : 'end' }; s.offered = true; s.phase = 'offer'; say(s, `P${i + 1} offers P${s.offer.to + 1} ${fmt(a.price)} for ${BOARD[a.pos].name}`); break;
    case 'accept': case 'decline': {
      const o = s.offer!; s.offer = null;
      if (a.k === 'accept' && s.pl[o.from].cash >= o.price) { s.pl[o.from].cash -= o.price; s.pl[o.to].cash += o.price; s.own[o.pos] = o.from; say(s, `P${o.to + 1} sells ${BOARD[o.pos].name} to P${o.from + 1} for ${fmt(o.price)}`); }
      else say(s, `P${o.to + 1} declines the offer for ${BOARD[o.pos].name}`);
      s.phase = o.back;
      break;
    }
  }
  return s;
}

// ------------------------------------------------------------------ computer players
function botPick(s: S, i: number, level: Level): Action {
  const L = legal(s, i), find = (k: string) => L.find((a) => a.k === k), p = s.pl[i];
  const reserve = level === 1 ? 600 : s.round < 8 ? 1200 : 2000;
  if (s.phase === 'offer') {
    const o = s.offer!, q = BOARD[o.pos], set = q.set;
    const giveSet = set >= 0 && groupOf(set).every((j) => j === o.pos || s.own[j] === o.from);
    const mine = set >= 0 ? groupOf(set).filter((j) => s.own[j] === i).length : 0;
    const need = giveSet ? 3 : mine >= 2 ? 2.5 : level === 1 ? 1.2 : 1.4;
    return o.price >= q.price * need || (p.cash < 300 && o.price >= q.price) ? find('accept')! : find('decline')!;
  }
  if (s.phase === 'debt') {
    if (find('pay')) return find('pay')!;
    const sells = L.filter((a) => a.k === 'sell').sort((a, b) => HOUSE[BOARD[b.pos].set] - HOUSE[BOARD[a.pos].set]);
    if (sells.length) return sells[0];
    const morts = L.filter((a) => a.k === 'mortgage').sort((a, b) => (fullSet(s, a.pos) ? 1 : 0) - (fullSet(s, b.pos) ? 1 : 0) || BOARD[a.pos].price - BOARD[b.pos].price);
    return morts[0] ?? find('bankrupt')!;
  }
  if (s.phase === 'buy') {
    const q = BOARD[p.pos], set = q.set;
    const completes = set >= 0 && groupOf(set).every((j) => j === p.pos || s.own[j] === i);
    const blocks = set >= 0 && groupOf(set).some((j) => j !== p.pos && s.own[j] >= 0 && s.own[j] !== i);
    return p.cash - q.price >= reserve || ((completes || blocks || q.k === 'rail') && p.cash - q.price >= 200) ? find('buy')! : find('skip')!;
  }
  // tidy up before rolling or ending: pay off mortgages, build, maybe make an offer
  const un = L.find((a) => a.k === 'unmortgage' && p.cash - unmortgageCost(a.pos) > reserve * 2.5);
  if (un) return un;
  const builds = L.filter((a) => a.k === 'build' && p.cash - HOUSE[BOARD[a.pos].set] >= reserve).sort((a, b) => cityRent(b.pos, s.houses[b.pos] + 1, true) - cityRent(a.pos, s.houses[a.pos] + 1, true));
  if (builds.length) return builds[0];
  if (level >= 2 && !s.offered && R.chance(0.15)) {
    const want = L.filter((a) => a.k === 'offer' && BOARD[a.pos].set >= 0 && groupOf(BOARD[a.pos].set).every((j) => j === a.pos || s.own[j] === i) && p.cash - a.price >= reserve);
    if (want.length) return want[want.length - 1];
  }
  if (s.phase === 'roll') {
    if (p.jail && find('card') && s.round < 20) return find('card')!;
    if (p.jail && find('fine') && s.round < 12 && p.cash > 3000) return find('fine')!;
    return find('roll')!;
  }
  return find('end')!;
}

// ------------------------------------------------------------------ drawing
const COLS = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#f97316'];
function tileRect(pos: number, B: number, c: number) {
  const w = (B - 2 * c) / 9, side = Math.floor(pos / 10), k = pos % 10;
  if (k === 0) return { x: [B - c, 0, 0, B - c][side], y: [B - c, B - c, 0, 0][side], w: c, h: c, side, corner: true };
  if (side === 0) return { x: B - c - k * w, y: B - c, w, h: c, side, corner: false };
  if (side === 1) return { x: 0, y: B - c - k * w, w: c, h: w, side, corner: false };
  if (side === 2) return { x: c + (k - 1) * w, y: 0, w, h: c, side, corner: false };
  return { x: B - c, y: c + (k - 1) * w, w: c, h: w, side, corner: false };
}
const short = (n: string) => ({ 'Howrah Station': 'Howrah', 'Chennai Central': 'Chennai', 'New Delhi Station': 'New Delhi', 'Mumbai CST': 'Mumbai CST', 'Electricity Board': 'Power Bd', 'Water Board': 'Water Bd' } as Record<string, string>)[n] ?? n;

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Business Bharat
A property-trading game across India, for play money.

- Everyone starts with ₹15,000 on **Start**. Roll two dice and move. Pass Start to collect ${fmt(START_PAY)}.
- Land on an unowned city, railway station or utility board and you may **buy** it. Land on someone else's and you pay **rent**.
- Own every city of a colour and its rent doubles — and you may **build** houses (up to four, then a hotel), evenly across the group. Rent rises steeply with every building.
- Railway stations charge more the more of them the owner has; utility boards charge a multiple of the dice.
- **Chance** and **Treasury** cards move you, pay you or charge you. **Income Tax** and **Wealth Tax** go to the bank.
- **Jail:** three doubles in a row, a card or the *Go to Jail* corner send you there. Get out by rolling a double, paying a ${fmt(FINE)} fine or using a card; after three turns you must pay.
- Short of money? **Sell** buildings back for half price or **mortgage** property for half its value (no rent while mortgaged). If you still cannot pay, you are bankrupt.
- **Offers:** on your turn, tap another player's property (with no buildings in its group) to offer to buy it.
- The last player left wins. With a round limit, the richest player (cash, property and buildings) wins when it is reached.

Tap one of your properties to build, sell, mortgage or pay off a mortgage.`,
  options: [
    { key: 'rounds', label: 'Length', type: 'select', default: 30, choices: [{ value: 20, label: 'Short (20 rounds)' }, { value: 30, label: '30 rounds' }, { value: 0, label: 'Until one is left' }] },
    { key: 'cash', label: 'Starting money', type: 'select', default: 15000, choices: [{ value: 10000, label: '₹10,000' }, { value: 15000, label: '₹15,000' }, { value: 20000, label: '₹20,000' }] },
  ],
  sound: (a) => (a.k === 'roll' ? 'dice' : a.k === 'buy' || a.k === 'pay' || a.k === 'build' ? 'coin' : a.k === 'bankrupt' ? 'lose' : 'click'),
  engine: {
    setup: (o) => {
      const s: S = {
        n: o.players, pl: Array.from({ length: o.players }, () => ({ cash: o.options.cash || 15000, pos: 0, jail: 0, cards: 0, out: false })),
        own: Array(40).fill(-1), houses: Array(40).fill(0), mort: Array(40).fill(false), turn: 0, doubles: 0, rs: (o.seed >>> 0) || 7, dice: [0, 0],
        phase: 'roll', debt: null, offer: null, chance: [], treasury: [], ci: 0, ti: 0, again: false, round: 1, maxRounds: o.options.rounds ?? 30, msg: 'Roll to start', card: '', offered: false, first: 0,
      };
      s.chance = shuffled(s, 16); s.treasury = shuffled(s, 16);
      return s;
    },
    toAct: (s) => (s.phase === 'over' ? [] : s.phase === 'offer' && s.offer ? [s.offer.to] : [s.turn]),
    legal,
    apply,
    result: (s) => {
      if (s.phase !== 'over') return null;
      const w = s.pl.map((_, i) => (s.pl[i].out ? -1 : worth(s, i)));
      const best = Math.max(...w);
      return { winners: w.map((x, i) => (x === best ? i : -1)).filter((i) => i >= 0), scores: w.map((x) => Math.max(0, x)) };
    },
    finish: (s0) => ({ ...s0, phase: 'over' as const }),
    status: (s, seat) => {
      const me = s.pl[seat];
      if (s.phase === 'offer' && s.offer?.to === seat) return `Offer: ${fmt(s.offer.price)} for your ${BOARD[s.offer.pos].name}`;
      if (s.turn !== seat) return `Round ${s.round}${s.maxRounds ? '/' + s.maxRounds : ''} · ${fmt(me?.cash ?? 0)}`;
      if (s.phase === 'debt') return `You owe ${fmt(s.debt!.amt)} — sell or mortgage to raise it`;
      if (s.phase === 'buy') return `Buy ${BOARD[me.pos].name}? You have ${fmt(me.cash)}`;
      return s.phase === 'roll' ? `Your roll · ${fmt(me.cash)}${me.jail ? ' · in Jail' : ''}` : `Your turn · ${fmt(me.cash)} · tap a property to manage it`;
    },
    bot: (s, i, level) => botPick(s, i, level),
  },
  scene: (s, ctx) => {
    const B = 800, c = 104, side = ctx.portrait ? 0 : 420, W = B + side + 20, H = ctx.portrait ? B + 420 : B;
    const items: Item[] = [{ k: 'rect', x: 0, y: 0, w: B, h: B, r: 10, fill: '#1c2a22', stroke: '#30363d', sw: 2 }];
    for (let pos = 0; pos < 40; pos++) {
      const q = BOARD[pos], t = tileRect(pos, B, c), owner = s.own[pos];
      items.push({ k: 'rect', id: 't' + pos, x: t.x + 1, y: t.y + 1, w: t.w - 2, h: t.h - 2, r: 3, fill: s.mort[pos] ? '#2d333b' : '#f2eedf', stroke: owner >= 0 ? COLS[owner % 6] : '#8b949e', sw: owner >= 0 ? 4 : 1, hl: 'soft' });
      const cx = t.x + t.w / 2, cy = t.y + t.h / 2;
      if (t.corner) {
        const label = { start: 'START →', jail: 'JAIL', rest: 'REST HOUSE', gojail: 'GO TO JAIL' }[q.k as 'start'] || q.name;
        items.push({ k: 'text', x: cx, y: cy + 6, t: label, size: 15, fill: q.k === 'gojail' ? '#b91c1c' : '#1f2328', weight: 800 });
        continue;
      }
      const rot = [0, 90, 180, -90][t.side], bar = 22;
      // colour band on the inner edge, then the name and price
      if (q.set >= 0) {
        const bx = t.side === 0 ? t.x : t.side === 1 ? t.x + t.w - bar : t.side === 2 ? t.x : t.x, by = t.side === 0 ? t.y : t.side === 2 ? t.y + t.h - bar : t.y;
        const bw = t.side === 1 || t.side === 3 ? bar : t.w, bh = t.side === 1 || t.side === 3 ? t.h : bar;
        items.push({ k: 'rect', x: bx + 1, y: by + 1, w: bw - 2, h: bh - 2, fill: SETS[q.set] });
        const hs = s.houses[pos];
        for (let k = 0; k < (hs === 5 ? 1 : hs); k++) {
          const hx = t.side === 1 || t.side === 3 ? bx + 5 : bx + 6 + k * 13, hy = t.side === 1 || t.side === 3 ? by + 6 + k * 13 : by + 5;
          items.push({ k: 'rect', x: hx, y: hy, w: hs === 5 ? (t.side % 2 ? 12 : 40) : 10, h: hs === 5 ? (t.side % 2 ? 40 : 12) : 10, r: 2, fill: hs === 5 ? '#dc2626' : '#16a34a', stroke: '#fff', sw: 1 });
        }
      }
      const sym = q.k === 'rail' ? 'RLY' : q.k === 'util' ? 'UTIL' : q.k === 'chance' ? '?' : q.k === 'treasury' ? '₹' : q.k === 'tax' ? '%' : '';
      items.push({ k: 'text', x: cx, y: cy, t: short(q.name), size: 11, fill: '#1f2328', weight: 700, rot: rot === 180 ? 0 : rot });
      if (sym) items.push({ k: 'text', x: cx + (t.side === 1 ? -14 : t.side === 3 ? 14 : 0), y: cy + (t.side === 0 ? 24 : t.side === 2 ? -16 : 4) + 5, t: sym, size: q.k === 'chance' || q.k === 'treasury' || q.k === 'tax' ? 24 : 12, fill: q.k === 'chance' ? '#ea580c' : q.k === 'treasury' ? '#0d9488' : '#334155', weight: 800 });
      if (q.price) items.push({ k: 'text', x: cx + (t.side === 1 ? 30 : t.side === 3 ? -30 : 0), y: cy + (t.side === 0 ? 40 : t.side === 2 ? -30 : 4), t: s.mort[pos] ? 'mortgaged' : fmt(q.price), size: 10, fill: s.mort[pos] ? '#f85149' : '#57606a', rot: t.side % 2 ? rot : 0 });
      if (q.tax) items.push({ k: 'text', x: cx + (t.side === 1 ? 30 : t.side === 3 ? -30 : 0), y: cy + (t.side === 0 ? 40 : t.side === 2 ? -30 : 4), t: fmt(q.tax), size: 10, fill: '#57606a', rot: t.side % 2 ? rot : 0 });
    }
    // tokens
    s.pl.forEach((p, i) => {
      if (p.out) return;
      const t = tileRect(p.pos, B, c), off = [[-16, -16], [16, -16], [-16, 16], [16, 16], [0, -28], [0, 28]][i];
      items.push({ k: 'piece', id: 'pl' + i, x: t.x + t.w / 2 + off[0] * (t.corner ? 1.3 : 0.7), y: t.y + t.h / 2 + off[1] * (t.corner ? 1.3 : 0.7) + (p.jail && p.pos === 10 ? -8 : 0), r: 11, fill: COLS[i % 6], stroke: '#fff', shape: 'pawn', z: 30 });
    });
    // the middle: title, dice, the last thing that happened
    items.push({ k: 'text', x: B / 2, y: B / 2 - 150, t: 'BUSINESS', size: 54, fill: '#e3b341', weight: 800, stroke: '#0d1117' });
    items.push({ k: 'text', x: B / 2, y: B / 2 - 100, t: 'B H A R A T', size: 26, fill: '#f0f6fc', weight: 700 });
    if (s.dice[0]) { items.push({ k: 'die', x: B / 2 - 40, y: B / 2 - 30, v: s.dice[0], size: 54 }, { k: 'die', x: B / 2 + 40, y: B / 2 - 30, v: s.dice[1], size: 54 }); }
    const say = (m: string) => youVerbs(m.replace(/P(\d)/g, (_, d) => ctx.names[+d - 1] ?? `Player ${d}`));
    const wrap = (m: string, n = 44) => { const out: string[] = []; let line = ''; for (const w of m.split(' ')) { if ((line + ' ' + w).trim().length > n) { out.push(line); line = w; } else line = (line + ' ' + w).trim(); } if (line) out.push(line); return out; };
    wrap(say(s.card || s.msg)).slice(0, 4).forEach((l, k) => items.push({ k: 'text', x: B / 2, y: B / 2 + 50 + k * 24, t: l, size: 17, fill: s.card ? '#ffd54f' : '#c9d1d9' }));
    // players
    const px = ctx.portrait ? 20 : B + 30, py0 = ctx.portrait ? B + 30 : 20;
    s.pl.forEach((p, i) => {
      const y = py0 + i * 64, mine = BOARD.filter((_, j) => s.own[j] === i).length, me = i === ctx.seat;
      items.push({ k: 'rect', x: px, y, w: 380, h: 56, r: 10, fill: i === s.turn && s.phase !== 'over' ? '#1f6feb33' : '#161b22', stroke: i === s.turn ? '#58a6ff' : '#30363d', sw: 2 });
      items.push({ k: 'circle', x: px + 24, y: y + 28, r: 11, fill: COLS[i % 6], stroke: '#fff', sw: 2 });
      items.push({ k: 'text', x: px + 46, y: y + 24, t: `${ctx.names[i] ?? 'P' + (i + 1)}${me ? ' (you)' : ''}${p.out ? ' · bankrupt' : p.jail ? ' · in Jail' : ''}`, size: 17, anchor: 'start', fill: p.out ? '#6e7681' : C.fg, weight: 700 });
      items.push({ k: 'text', x: px + 46, y: y + 46, t: `${fmt(p.cash)} · ${mine} propert${mine === 1 ? 'y' : 'ies'} · worth ${fmt(worth(s, i))}${p.cards ? ' · jail card' : ''}`, size: 13, anchor: 'start', fill: '#8b949e' });
    });
    items.push({ k: 'text', x: px + 190, y: py0 + s.n * 64 + 26, t: `Round ${s.round}${s.maxRounds ? ' of ' + s.maxRounds : ''}`, size: 15, fill: '#8b949e' });
    return { w: W, h: H, bg: '#0d1117', items, banner: s.phase === 'over' ? 'Game over' : undefined };
  },
};
export default game;
