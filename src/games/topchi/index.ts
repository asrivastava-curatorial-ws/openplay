/** Topchi — cannon carts, hills that break, and eighteen daft things to shoot. */
import type { TurnGame } from '../../core/types';
import { C, PCOL, type Item } from '../../core/scene';
import { layout } from '../../kits/board';
import { CELL, H, N, W, engine, top, wep, type S, type WeaponK } from './engine';

const game: TurnGame<S> = {
  kind: 'turn', engine,
  custom: { remote: true, when: () => true, load: () => import('./view') },
  rules: `## Topchi
Everybody has a cart with a cannon on a hill. Take turns to aim and fire. The last cart standing wins the round.

## Your turn
* **Aim** by dragging on the picture, away from your cart: the direction sets the angle, the distance the power. Or use the buttons, or the arrow keys (with Shift for bigger steps).
* Look at the **wind** at the top: it pushes everything in the air.
* Choose what to fire, then press **Fire** (or Space). That ends your turn.
* You may drive a little first (A and D). There is fuel for sixteen steps in each round.

## The ground
Every blast takes a bite out of the hill, and loose earth falls down. A cart that drops a long way is hurt. You can also heap up earth with a Mitti Bomb.

## In the bag
The plain Gola never runs out. Everything else is dealt at the start of a round:
* **Teen Tirkat, Nariyal, Anaar, Hawai Hamla:** several bangs at once
* **Laddu** rolls downhill, **Tappa Gend** bounces, **Chuha** digs through the hill
* **Kabutar** turns towards the nearest rival, **Bijli** strikes from the sky, **Jalebi** flies in loops
* **Imli Ras** runs downhill, **Phawda** takes the hill away
* **Dhaal** is a shield, **Cutting Chai** mends you, **Chhoo Mantar** takes you somewhere else

## Points
You get a point for every point of damage, and 50 for winning a round. Hitting yourself or your team costs points. Most rounds won decides the match, then points.

For two to eight players: against the computer, on one device, or over WiFi. With four, six or eight you can play in two teams.`,
  options: [
    { key: 'rounds', label: 'Rounds', type: 'select', default: 3, choices: [{ value: 1, label: 'One' }, { value: 3, label: 'Three' }, { value: 5, label: 'Five' }] },
    { key: 'teams', label: 'Two teams (4, 6 or 8 players)', type: 'toggle', default: false },
    { key: 'wind', label: 'Wind', type: 'select', default: 40, choices: [{ value: 0, label: 'None' }, { value: 40, label: 'Breeze' }, { value: 80, label: 'Storm' }] },
    { key: 'walls', label: 'Sides', type: 'select', default: 'open', choices: [{ value: 'open', label: 'Open' }, { value: 'wrap', label: 'Round and round' }, { value: 'bounce', label: 'Bounce' }] },
    { key: 'bag', label: 'Weapons', type: 'select', default: 'deal', choices: [{ value: 'deal', label: 'Dealt at random' }, { value: 'all', label: 'Everything' }] },
    { key: 'land', label: 'Place', type: 'select', default: 'any', choices: [{ value: 'any', label: 'Surprise' }, { value: 'chai', label: 'Tea hills' }, { value: 'chhat', label: 'Rooftops' }, { value: 'baoli', label: 'Stepwell' }, { value: 'jantar', label: 'Observatory' }, { value: 'junction', label: 'Railway yard' }, { value: 'kabaad', label: 'Scrapyard' }] },
  ],
  seatLabels: (o, n) => (o.teams && n >= 4 && n % 2 === 0 ? Array.from({ length: n }, (_, i) => (i % 2 ? 'Red team' : 'Blue team')) : []),
  sound: () => null,
  // a plain picture for the moment before the real one has loaded
  scene: (s, ctx) => {
    const L = layout(ctx, W, H), items: Item[] = [], pts: number[] = [L.bx, L.by + H]; for (let i = 0; i < N; i += 3) pts.push(L.bx + i * CELL, L.by + H - s.ground[i]); pts.push(L.bx + W, L.by + H);
    items.push({ k: 'path', d: 'M' + pts.map((v, i) => (i % 2 ? v + ' ' : v + ',')).join('') + 'Z', fill: '#6b4a34' } as Item);
    s.guns.forEach((u, i) => { if (u.hp > 0) items.push({ k: 'circle', x: L.bx + u.x, y: L.by + H - top(s.ground, u.x) - 12, r: 14, fill: PCOL[i] }, { k: 'text', x: L.bx + u.x, y: L.by + H - top(s.ground, u.x) - 34, t: `${ctx.names[i]} ${u.hp}`, size: 15, fill: C.fg } as Item); });
    if (s.phase === 'aim') items.push({ k: 'text', x: L.bx + W / 2, y: L.by + 30, t: `${ctx.names[s.turn]}: ${wep(s.guns[s.turn].w as WeaponK).name}`, size: 22, fill: C.fg } as Item);
    return { w: L.W, h: L.H, items };
  },
};
engine.steady = true;
engine.status = (s, seat) => (s.phase === 'aim' ? (s.turn === seat ? 'Your shot' : '') : s.phase === 'between' ? `Round ${s.round} is over` : '');
export default game;
