/** The three stages of Operation Bichhu, laid out street by street. Each is a run of stops for the
 *  camera; at each stop the gangsters, bystanders, gas cylinders and gun crates are placed by the
 *  things they hide behind, so the covers and the people always agree. */
import { Builder, FH, type StageDef } from './world';

const SHOPS1 = ['SHARMA SWEETS', 'NEW BOMBAY CLOTH', 'RATAN JEWELLERS', 'GUPTA HARDWARE', 'ANAND MEDICAL', 'STAR MOBILE', 'ROYAL FOOTWEAR', 'PERFECT TAILORS', 'JAI HIND BOOKS', 'LUCKY STORES', 'SAI FRUITS', 'NAVRANG SAREES', 'DELUXE PHOTO', 'BHARAT ELECTRICALS', 'CITY BAKERY', 'SAI FLOUR MILL'];

/** Stage 1: a hold-up at a jeweller's in the old bazaar, the lanes or the rooftops, the market square,
 *  and Moti Seth in his godown yard. Daylight. The street runs north (v) from the origin. */
export function stage1(): StageDef {
  const b = new Builder('The Bazaar', 'Stage 1 · The Bazaar', 'The Bichhu gang is robbing Ratan Jewellers. Clear the bazaar and catch Moti Seth.', 'day', 'Moti Seth');
  // ---- the ground
  b.put('road', 0, 44, 'f', [8, 0, 128]);
  b.put('pave', -5, 44, 'f', [2, 0.15, 128]); b.put('pave', 5, 44, 'f', [2, 0.15, 128]);
  b.put('pave', -18.5, 80, 'f', [5, 0.02, 42]); b.put('pave', -11, 62, 'f', [10, 0.02, 4]); b.put('pave', 11, 52, 'f', [10, 0.02, 4]);
  b.put('stone', -4, 122, 'f', [56, 0.02, 44]);
  b.put('yard', 0, 166, 'f', [38, 0.02, 40]);
  // ---- the buildings on the left of the street (fronts face right, +x runs ahead)
  type BO = Parameters<Builder['bldg']>[5];
  const L = (v0: number, v1: number, floors: number, o: BO = {}) => b.bldg(-11, (v0 + v1) / 2, 'r', v1 - v0, floors, o);
  const R = (v0: number, v1: number, floors: number, o: BO = {}) => b.bldg(11, (v0 + v1) / 2, 'l', v1 - v0, floors, o);
  L(-22, -14, 2, { sign: 'SAI FRUITS' }); L(-14, -6, 2, { sign: SHOPS1[0] }); L(-6, 2, 3, { sign: SHOPS1[1] }); L(2, 10, 2, { shop: false });
  const jewel = L(10, 21, 3, { sign: SHOPS1[2], glass: true, c: '#e9d8b4' });
  L(21, 29, 2, { sign: SHOPS1[3] }); L(29, 37, 4, { sign: SHOPS1[4] }); const L7 = L(37, 45, 3, { sign: SHOPS1[5] }); L(45, 52, 2, { shop: false });
  const L9 = L(52, 60, 3, { sign: SHOPS1[6] });
  const L10 = L(64, 72, 3, { sign: SHOPS1[7], back: true }); const L11 = L(72, 80, 3, { shop: false, back: true }); const L12 = L(80, 88, 4, { sign: SHOPS1[8], back: true }); const L13 = L(88, 100, 3, { sign: SHOPS1[9], back: true });
  // ---- and on the right (fronts face left, +x runs back towards the start)
  R(-22, -14, 3, { shop: false }); R(-14, -5, 2, { sign: SHOPS1[10] }); R(-5, 3, 3, { shop: false }); R(3, 11, 2, { sign: SHOPS1[11] }); R(11, 20, 3, { shop: false });
  const R5 = R(20, 28, 2, { sign: SHOPS1[12] }); R(28, 36, 3, { sign: SHOPS1[13] }); R(36, 50, 2, { sign: SHOPS1[14] });
  const R8 = R(54, 60, 3, { shop: false });
  const R10 = R(64, 72, 3, { shop: false, tank: 0 }); R(72, 80, 3, { sign: 'MAHALAXMI TRADERS', tank: 0 }); R(80, 88, 3, { shop: false, tank: 0 }); const R13 = R(88, 100, 3, { sign: 'NEW INDIA HOTEL', tank: 0 });
  // the side lane on the right at v 46–50 (walled off at the back), and the ladder up to the roofs at v 60–64
  b.put('wall', 15.8, 52, 'l', [4, 3, 0.4], { c: '#c9b79c' });
  b.put('ladder', 6.4, 63.7, 'l', [0.6, 9.9, 0.2]); b.put('wall', 15.8, 62, 'l', [4, 3, 0.4], { c: '#c9b79c' });
  b.put('stairs', 10.5, 101.5, 'b', [1.4, 9.9, 3.2]);
  void R10;
  // the lane behind the left-hand shops: little houses on its far side (fronts face right)
  const LH = (v0: number, v1: number, floors: number, o: BO = {}) => b.bldg(-26, (v0 + v1) / 2, 'r', v1 - v0, floors, { shop: false, ...o });
  LH(48, 56, 2); LH(56, 64, 2); const LH2 = LH(64, 71, 3); const LH3 = LH(71, 78, 2, { shop: true, sign: SHOPS1[15] }); const LH4 = LH(78, 86, 3); const LH5 = LH(86, 93, 2); const LH6 = LH(93, 100, 3, { doorX: 1.5 });
  b.put('wall', -18.5, 57.5, 'f', [6, 3, 0.4], { c: '#b9a58a' });
  // ---- the market square (v 100–144) and the buildings round it
  for (const [v0, v1, f] of [[100, 109, 3], [109, 118, 2], [118, 127, 3], [127, 135, 2], [135, 144, 3]] as const) b.bldg(-35, (v0 + v1) / 2, 'r', v1 - v0, f, { sign: f === 2 ? undefined : 'KHAN BROS.', shop: f !== 2 });
  for (const [v0, v1, f] of [[100, 108, 2], [108, 117, 3], [117, 126, 3], [126, 135, 2], [135, 144, 2]] as const) b.bldg(27, (v0 + v1) / 2, 'l', v1 - v0, f, { shop: f === 3, sign: f === 3 ? 'SAGAR STORES' : undefined });
  b.bldg(20, 95, 'f', 8, 2, { shop: false, d: 8 }); b.bldg(-33, 95, 'f', 4, 2, { shop: false, d: 8 });
  for (const [u0, u1, f] of [[-30, -21, 3], [-21, -13, 2], [-13, -5, 3], [5, 13, 2], [13, 22, 3]] as const) b.bldg((u0 + u1) / 2, 148, 'b', u1 - u0, f, { shop: f === 3, sign: f === 3 ? 'GRAIN MANDI' : undefined, d: 8 });
  const gate = b.put('gate', 0, 145, 'b', [10, 6.5, 2], { c: '#c47a4a', o: { pillar: 1.6 } });
  const gateL = b.zone(-4.2, 145, 1.6, 6.5, 2), gateR = b.zone(4.2, 145, 1.6, 6.5, 2);
  const clock = b.put('clock', -4, 124, 'b', [3.2, 13, 3.2], { c: '#d9c6a0' });
  // ---- the godown yard (v 152–182) behind the gate
  const shed = b.put('shed', 0, 188, 'b', [28, 7, 12], { c: '#9aa3a8', o: { recess: 4, openW: 7, openX: 3, doorH: 4.6, sign: 'MOTI & SONS GODOWN' } });
  b.put('shed', -24, 166, 'r', [24, 6, 10], { c: '#a59c8f', o: { recess: 0.3, openW: 4, doorH: 3.8 } }); b.put('shed', 24, 166, 'l', [24, 6, 10], { c: '#a59c8f', o: { recess: 0.3, openW: 4, doorH: 3.8 } });
  // street furniture: poles and wires, scooters, bunting, laundry, trees
  for (let v = -10; v < 100; v += 14) { b.put('pole', -4.6, v, 'r', [0.3, 8.5, 0.3]); if (v + 7 < 100) b.put('pole', 4.6, v + 7, 'l', [0.3, 8.5, 0.3]); }
  b.put('wires', 0, 44, 'f', [9.2, 7.6, 112], { cover: false });
  for (const v of [8, 30, 53, 74, 92]) b.put('bunting', 0, v, 'f', [12, 7, 0.1]);
  for (const [u, v] of [[-4.6, 6], [4.7, -2], [-4.7, 44], [4.7, 9], [-4.5, 70], [4.6, 82]] as const) b.put('scooter', u, v, u < 0 ? 'r' : 'l', [0.7, 1.1, 1.8]);
  for (const v of [74, 84]) b.put('laundry', -18.5, v, 'f', [5, 4.6, 0.1]);
  for (const [u, v] of [[-24, 113], [16, 132], [-24, 138], [15, 105]] as const) b.put('tree', u, v, 'f', [4, 7, 4]);

  // ================================================================ the rail
  // 1. the jeweller's: they come out with the loot
  const getaway = b.put('car', -1.2, 24.5, 'r', [1.8, 1.45, 4.3], { c: '#3d5a80' });
  b.glass(jewel, -4.9, -0.8, 0.5, 2.9, 5 - 2.2 + 0.05); b.glass(jewel, 0.8, 4.9, 0.5, 2.9, 5 - 2.2 + 0.05);
  b.stop({ at: [0.4, 2], via: [[0.4, -18]], look: [-3.4, 18, 1.6], travel: 4.5, title: 'Stage 1 · The Bazaar' }, () => [
    b.door(jewel, 0.3), b.door(jewel, 1.4, 'thug', { tx: 2.2, out: 1.6 }),
    b.run([-5, 10], [2.8, 14.5], 1.8, 'civ'),
    b.pop(getaway, -1, 2.3), b.pop(getaway, 1, 3.2, 'heavy'),
    b.door(jewel, 4.4, 'thug', { tx: -2, out: 1.2 }), b.balc(jewel, 1, 2.6, 5.2),
  ]);
  // 2. down the street: a fruit cart, an auto, a balcony
  const cart = b.put('cart', 3.1, 20, 'f', [1.2, 1.0, 2.2], { o: { load: 'fruit' } });
  const auto = b.put('auto', -2.9, 30.2, 'r', [1.35, 1.75, 2.7], { c: '#2e7d32' });
  const stall = b.put('stall', 4.9, 30.5, 'l', [2.6, 2.6, 1.4], { o: { goods: 'veg' } });
  b.stop({ at: [1.3, 12], look: [0.4, 30, 1.8] }, () => [
    b.pop(cart, -1, 0.3), b.step(auto, -1, 1.0), b.balc(R5, 1, 2.2, 1.8),
    b.walk([-3.8, 37], [3.6, 35.5], 2.2), b.pop(stall, 0, 3.0), b.pop(cart, 1, 4.4, 'heavy'), b.step(auto, 1, 5.6),
  ]);
  // 3. the chai stall and its gas cylinders, a car across the road, a bomber on a roof further on
  const car2 = b.put('car', 1.8, 35.5, 'l', [1.8, 1.45, 4.3], { c: '#c0392b' });
  const chai = b.put('stall', -4.9, 38, 'r', [2.6, 2.6, 1.4], { o: { goods: 'chai', sign: 'CHAI' } });
  b.gas(-3.85, 38.5); b.gas(-3.7, 39.0);
  b.stop({ at: [2.2, 26.6], look: [-0.2, 42, 3.2] }, () => [
    b.pop(car2, -1, 0.4), b.pop(chai, -1, 1.0), b.pop(chai, 1, 1.5), b.roof(R8, 4, 2.2, 'bomber'),
    b.pop(car2, 1, 3.4, 'heavy'), b.balc(L7, 1, 0, 4.4), b.pop(car2, -1, 6.0),
  ]);
  // 4. a gun crate on a stall; they run out of the side lane
  const stall3 = b.put('stall', 4.9, 49, 'l', [2.6, 2.6, 1.4], { o: { goods: 'toys' } });
  const crates = b.put('crates', -3.5, 51, 'f', [1.5, 1.15, 1.3]);
  b.addBalc(R8, 1, 1.4);
  b.stop({ at: [-1.2, 37], via: [[-1.4, 33.6]], look: [0.5, 56, 1.9] }, () => {
    b.pickup(4.6, 49, 1.25, 'auto');
    return [
      b.run([8.6, 52], [3.4, 53.2], 0.4), b.run([9.6, 51.6], [0.9, 55.4], 1.2), b.pop(crates, 0, 2.0), b.run([10.4, 52.4], [4.1, 56.4], 3.0, 'heavy'),
      b.balc(L9, 1, -2, 4.0), b.drop([6.7, 55.6, FH], [4.4, 56], 5.0), b.pop(crates, 1, 6.2), b.pop(stall3, 0, 0.9, 'civ'),
    ];
  });
  // 5. the getaway van and a cart of gas cylinders
  const van = b.put('van', -0.6, 59, 'r', [2.0, 2.15, 4.8], { c: '#f2f2f2' });
  const gascart = b.put('cart', 4.2, 57.5, 'l', [1.2, 1.0, 2.2], { o: { load: 'gas' } });
  b.gas(4.2, 57.1, 1.0); b.gas(4.2, 57.5, 1.0); b.gas(4.2, 57.9, 1.0);
  b.stop({ at: [0, 46.5], look: [0, 62, 2.6] }, () => [
    b.step(van, -1, 0.3), b.step(van, 1, 0.8), b.balc(L10, 2, 0, 1.8, 'sniper'), b.pop(gascart, -1, 2.4), b.pop(gascart, 1, 2.9),
    b.step(van, -1, 3.8, 'heavy'), b.walk([-5, 53], [-1.4, 52.5], 4.6), b.step(van, 1, 5.6, 'bomber'),
  ]);
  // 6. which way? the lanes on the left or the rooftops on the right
  b.put('sign', -4.6, 61, 'r', [1.6, 2.6, 0.1], { o: { arrow: 'l', text: 'THE LANES' } });
  b.put('sign', 4.6, 61, 'l', [1.6, 2.6, 0.1], { o: { arrow: 'r', text: 'ROOFTOPS' } });
  b.stop({ at: [0, 50.5], look: [0, 64, 2.1], travel: 1.6, choice: { left: 'a1', right: 'b1', labels: ['The lanes', 'The rooftops'], at: [[-4.6, 61, 2.35], [4.6, 61, 2.35]] } });

  // ---- branch A: the lane
  const lcrates = b.put('crates', -20.2, 72.5, 'r', [1.3, 1.1, 1.6]);
  const lcart = b.put('cart', -16.9, 78, 'f', [1.2, 1.0, 2.2], { o: { load: 'sacks' } });
  b.stop({ id: 'a1', at: [-18.6, 63.2], via: [[-3.6, 56.8], [-4.2, 62.2], [-12, 62.2]], look: [-18.6, 82, 2.4], title: 'The lanes' }, () => [
    b.door(LH2, 0.4, 'thug', { out: 0.9 }), b.pop(lcrates, 0, 1.2), b.balc(LH4, 1, -1.5, 2.0), b.hostage([-18.2, 80.5], 2.8),
    b.pop(lcart, 1, 4.2), b.door(LH3, 4.8, 'heavy', { out: 1.0 }), b.balc(LH4, 1, -1.5, 6.0, 'bomber'),
  ]);
  const lcrates2 = b.put('crates', -20.2, 87, 'r', [1.3, 1.2, 1.6]);
  b.pots(-16.6, 85.2);
  b.addBalc(LH4, 1, 2.4);
  b.stop({ at: [-18.6, 75], look: [-18.4, 94, 3.6] }, () => {
    b.pickup(-20.2, 87, 1.4, 'shotgun');
    return [
      b.run([-17.2, 101.5], [-18.2, 92.5], 0.5), b.run([-20.3, 101.5], [-19.6, 95], 1.3), b.drop([-20.4, 82.4, FH], [-18.8, 85.6], 2.4),
      b.balc(LH4, 1, 2.4, 2.0, 'bomber'), b.door(LH5, 3.4), b.pop(lcrates2, -1, 4.6), b.run([-17, 101.5], [-17.6, 93.8], 5.6, 'heavy'),
    ];
  });
  const lstall = b.put('stall', -17.1, 97.5, 'l', [2.4, 2.6, 1.3], { o: { goods: 'chai', sign: 'CHAI' } });
  b.gas(-16.3, 99.2);
  const sqcart = b.put('cart', -17.5, 106.5, 'r', [1.2, 1.0, 2.2], { o: { load: 'fruit' } });
  b.addBalc(LH6, 1, -1.6);
  b.stop({ at: [-16.7, 89.5], look: [-18.5, 108, 2.8] }, () => [
    b.pop(lstall, -1, 0.4), b.pop(lstall, 1, 0.9), b.run([-13, 110], [-16, 105.6], 1.6), b.balc(LH6, 1, -1.6, 2.4),
    b.walk([-24.5, 112], [-19.5, 113], 3.0), b.pop(sqcart, 0, 3.6, 'heavy'), b.balc(LH6, 1, -1.6, 4.8, 'bomber'),
  ]);
  b.stop({ id: 'a4', at: [-8, 102.5], via: [[-18.6, 101]], look: [-5, 122, 2.4], next: 'sq1' });

  // ---- branch B: the rooftops (roofs at 9.9 m)
  const tank2 = b.put('tank', 9.6, 84, 'l', [1.5, 1.5, 1.5], { y: 9.9 });
  b.put('tank', 13.6, 70, 'l', [1.5, 1.5, 1.5], { y: 9.9 });
  b.addBalc(L11, 2, 0);
  b.stop({ id: 'b1', at: [7.1, 66.5, 11.5], via: [[2.6, 56], [3.2, 62], [7.4, 62], [7.4, 62, 11.5]], look: [-6, 80, 8.6], title: 'The rooftops' }, () => [
    b.roof(L11, -1.5, 0.4), b.roof(L11, 1.2, 1.1, 'bomber'), b.balc(L11, 2, 0, 2.0), b.roof(L12, 1.5, 2.8, 'sniper'),
    b.roof(L11, 2.4, 3.8), b.balc(L11, 2, 0, 5.0, 'heavy'), b.roof(L12, -2.5, 5.8),
  ]);
  const ac = b.put('acunit', 12.8, 92, 'l', [1.0, 1.1, 1.6], { y: 9.9 });
  b.stop({ at: [10, 76.5, 11.5], look: [9, 96, 10.4] }, () => {
    b.pickup(9.6, 84, 1.5 + 9.9, 'magnum');
    return [
      b.step(tank2, -1, 0.5), b.pop(ac, -1, 1.2), b.run([10.8, 99.6, 9.9], [11.4, 95.6, 9.9], 2.0), b.step(tank2, 1, 2.8, 'heavy'),
      b.run([10.2, 99.6, 9.9], [12.3, 96.9, 9.9], 3.8, 'bomber'), b.pop(ac, 1, 4.6), b.step(tank2, -1, 5.6),
    ];
  });
  b.stop({ at: [6.5, 99.6, 11.6], via: [[11.8, 86, 11.5]], look: [-8, 113, 3] }, () => [
    b.pop(sqcart, 0, 0.4), b.run([-2, 118], [-6, 111], 1.0), b.walk([-12, 106], [-16, 104], 1.8),
    b.run([4, 120], [0, 112], 2.4, 'heavy'), b.step(clock, -1, 3.2), b.run([-14, 118], [-10, 112], 4.0, 'bomber'), b.step(clock, 1, 5.0),
  ]);
  b.stop({ id: 'b4', at: [-8, 102.5], via: [[9.6, 99.5, 11.5], [10.2, 100.8, 11.5], [9.4, 102.6, 6.4], [7.6, 103.6, 1.6]], look: [-5, 122, 2.4] });
  void R13;

  // ---- the square: stalls round the clock tower
  const sq = [b.put('stall', -10.5, 115.5, 'b', [2.6, 2.6, 1.4], { o: { goods: 'veg' } }), b.put('stall', -4.5, 115.5, 'b', [2.6, 2.6, 1.4], { o: { goods: 'fruit' } }), b.put('stall', 0.5, 118.5, 'b', [2.6, 2.6, 1.4], { o: { goods: 'flowers' } })];
  b.stop({ id: 'sq1', at: [-6, 105], look: [-5, 124, 4], travel: 1.8, title: 'The market square' }, () => [
    b.pop(sq[0], 0, 0.3), b.pop(sq[1], -1, 0.9), b.step(clock, -1, 1.6), b.walk([-9, 118.5], [-12, 120], 1.2), b.pop(sq[2], 1, 2.4, 'heavy'),
    b.step(clock, 1, 3.4), b.pop(sq[1], 1, 4.2), { t: 4.6, k: 'thug', at: b.lp(clock, 0, 9.4, 1.9), how: 'pop' }, b.pop(sq[0], 1, 5.4, 'bomber'),
  ]);
  const sqcrates = b.put('crates', 5.5, 132, 'f', [1.6, 1.15, 1.3]);
  const sqcart2 = b.put('cart', -6, 134, 'r', [1.2, 1.0, 2.2], { o: { load: 'gas' } });
  b.gas(-6.4, 134, 1.0); b.gas(-6, 134, 1.0); b.gas(-5.6, 134, 1.0);
  b.stop({ at: [2, 118.5], via: [[-1, 110]], look: [1, 138, 2.4] }, () => {
    b.pickup(5.5, 132, 1.15, 'life');
    return [
      b.pop(sqcrates, -1, 0.4), b.pop(sqcart2, -1, 0.8), b.pop(sqcart2, 1, 1.2), b.step(gateL, 1, 1.9),
      b.pop(sqcrates, 1, 2.8, 'heavy'), b.step(gateR, -1, 3.6, 'bomber'), b.walk([-2, 128], [4.5, 128.5], 4.4), b.pop(sqcart2, -1, 5.6),
    ];
  });
  b.stop({ at: [-1, 130.5], look: [0, 147, 3.6] }, () => [
    b.roof(gate, -3, 0.3, 'sniper', { back: 0.6 }), b.step(gateL, 1, 1.0), b.step(gateR, -1, 1.6), b.roof(gate, 3, 2.4, 'bomber', { back: 0.6 }),
    b.step(gateL, 1, 3.6, 'heavy'), b.roof(gate, 0, 4.4, 'sniper', { back: 0.6 }),
  ]);
  // ---- the godown yard: Moti Seth, his truck, his sacks
  const truck = b.put('truck', -3.2, 168.5, 'r', [2.4, 3.0, 7.5], { c: '#1f6feb', o: { load: 'sacks' } });
  const sacks = b.put('sacks', 4.5, 166, 'f', [2.6, 1.15, 1.6]);
  const sacks2 = b.put('sacks', 7.5, 174, 'f', [2.4, 1.15, 1.4]);
  b.drum(2.4, 167.2); b.drum(2.9, 167.8);
  b.stop({ at: [0.5, 153.5], via: [[0, 141], [0, 149]], look: [0, 170, 2.4], title: 'Moti Seth' }, () => [
    { t: 1.0, k: 'boss', at: b.lp(truck, -0.5, 1.25, -1.2), how: 'stand', name: 'Moti Seth', spots: [b.lp(truck, -0.5, 1.25, -1.2), b.behind(sacks, -1), b.lp(truck, -0.5, 1.25, -2.9), b.behind(sacks2, 0)] },
    b.door(shed, 3.0, 'thug', { tx: -1.5 }), b.pop(sacks, 1, 6.0), b.door(shed, 9.0, 'heavy', { tx: 1.5 }), b.roof(shed, -6, 13, 'bomber'),
    b.door(shed, 17, 'thug', { tx: 0.5 }), b.pop(sacks2, 1, 21), b.roof(shed, 6, 26, 'sniper'), b.door(shed, 31, 'heavy', { tx: -2 }), b.pop(sacks, -1, 36),
    b.door(shed, 42, 'thug'), b.roof(shed, -4, 48, 'bomber'), b.door(shed, 54, 'heavy'), b.pop(sacks2, -1, 60),
  ]);
  return b.done();
}


const BOXES = ['#b03a2e', '#1f618d', '#1e8449', '#d35400', '#7d8a8f', '#7b241c', '#2e86c1', '#b7950b', '#5b2c6f', '#a04000'];
const LINES = ['OCEAN STAR', 'SEA HAWK', 'BHARAT LINES', 'BLUE WHALE', 'TRANS ASIA', 'KONKAN CARGO', 'SAGARMALA', 'NEPTUNE'];

/** Stage 2: the gang's loot is going out by sea. The dock gate, the warehouses, then the container yard
 *  or through Warehouse 2, out onto the quay under the cranes, and Captain Lobo on the deck of his ship.
 *  Sunset. The dock road runs north (v) from the gate. */
export function stage2(): StageDef {
  const b = new Builder('The Docks', 'Stage 2 · The Docks', 'The loot is being loaded onto a ship. Get through the docks and stop Captain Lobo before he sails.', 'dusk', 'Captain Lobo');
  let ci = 0;
  const box = (u: number, v: number, face: 'f' | 'r', y = 0, long = false) => b.put('container', u, v, face, [2.44, 2.6, long ? 12.2 : 6.06], { y, c: BOXES[ci % BOXES.length], o: { text: LINES[ci++ % LINES.length] } });
  const stack = (u: number, v: number, face: 'f' | 'r', n: number, long = false) => { let h: ReturnType<typeof box> | null = null; for (let i = 0; i < n; i++) h = box(u, v, face, i * 2.6, long); return h!; };
  // ---- the ground: the dock yard, the road in, the quay edge and the harbour
  b.put('yard', 0, 50, 'f', [96, 0.02, 152]);
  b.put('road', 0, 16, 'f', [9, 0, 64]);
  b.put('water', 0, 230, 'f', [420, 0, 209], { y: -1.6 });
  b.put('quayedge', 0, 125.5, 'b', [96, 1.6, 0.6], { y: -1.6 });
  for (let u = -42; u <= 42; u += 7) b.put('bollard', u, 124.8, 'b', [0.5, 0.7, 0.5]);
  // ---- the gate
  b.put('fence', -24, 6, 'b', [36, 2.6, 0.1]); b.put('fence', 25, 6, 'b', [34, 2.6, 0.1]);
  b.put('boom', -4.4, 6.2, 'b', [4.6, 1.1, 0.2]);
  const booth = b.put('booth', -3.6, 9, 'r', [2.2, 2.6, 2.4], { c: '#e8e2cf' });
  // ---- the warehouses on the left (fronts face right) and Warehouse 2, hollow, for one way through
  const w1 = b.put('shed', -15, 22, 'r', [24, 8, 18], { c: '#8a96a0', o: { recess: 3.5, openW: 6, openX: 0, doorH: 5.5, sign: 'WAREHOUSE 1' } });
  b.put('shed', -15, 0, 'r', [16, 7, 18], { c: '#9b8f80', o: { recess: 0.3, openW: 5, openX: 0, doorH: 4.5 } });
  b.put('hall', -16, 56, 'r', [28, 8.5, 20], { c: '#7f8c95', o: { open: { f: [[-11, -5]], r: [[-2.5, 2.5]] }, doorH: 5.8, sign: 'WAREHOUSE 2' } });
  b.put('shed', -31, 88, 'r', [22, 7.5, 18], { c: '#8d9aa2', o: { recess: 0.3, openW: 5, openX: 3, doorH: 4.5 } });
  // ---- containers on the right of the road
  stack(7.6, 22, 'f', 2); stack(10.3, 22, 'f', 1); const c31 = stack(7.8, 30.5, 'f', 3); stack(10.5, 30.5, 'f', 2);
  // the container yard (one way through): an aisle east at v 42–46.4, a cross aisle north at u 18.4–22.6
  for (const [u, n] of [[13, 2], [19.6, 1], [22.1, 2], [30, 3], [34.4, 2]] as const) stack(u, 38.55, 'f', n);
  for (const [u, n] of [[12, 2], [27.5, 1], [35.5, 2]] as const) stack(u, 47.8, 'r', n);
  stack(41.5, 44.2, 'f', 2);
  for (const [v, n] of [[55, 2], [62.5, 3], [73, 2], [80.5, 1]] as const) stack(17.1, v, 'f', n);
  for (const [v, n] of [[56, 1], [63.5, 2], [74, 3], [81.5, 2]] as const) stack(23.9, v, 'f', n);
  // ---- the quay: cranes, the ship and its gangway, the deckhouse
  b.put('crane', -20, 113, 'f', [16, 26, 10], { c: '#e8a317' }); b.put('crane', 26, 113, 'f', [16, 26, 10], { c: '#e8a317' });
  b.put('ship', 0, 134, 'l', [14, 8.2, 78], { y: -2, c: '#24364d', o: { deck: 8.2, name: 'SEA SCORPION' } });
  const deck = 6.2;
  b.put('gangway', -4, 125.6, 'f', [1.3, deck, 9.6]);
  const house = b.bldg(27, 134, 'l', 10, 3, { shop: false, d: 10, c: '#eef0f2', y: deck, noTank: true, plain: true });
  b.put('hatch', -16, 134, 'f', [9, 1.05, 8], { y: deck, c: '#2d5a3d' }); b.put('hatch', 2, 134, 'f', [9, 1.05, 8], { y: deck, c: '#2d5a3d' });
  const dcr = b.put('crates', 17.5, 136.8, 'f', [2.6, 1.15, 1.4], { y: deck });
  const dcr2 = b.put('crates', 15.6, 131.4, 'f', [2.4, 1.15, 1.3], { y: deck });
  b.put('lifeboat', 19, 140.2, 'l', [2.2, 1.3, 7], { y: deck + 1.2, c: '#f39c12' });
  for (const [u, v] of [[-26, 116], [-10, 118.5], [14, 117.6], [34, 116]] as const) b.put('lamp2', u, v, 'b', [0.4, 12, 0.4]);

  // ================================================================ the rail
  const jeep = b.put('jeep', 5.6, 16.5, 'f', [1.9, 1.8, 4.2], { c: '#4b5320' });
  b.stop({ at: [0.4, -1], via: [[0.4, -18]], look: [1.0, 18, 2.4], travel: 4.2, title: 'Stage 2 · The Docks' }, () => [
    b.peek([-3.4, 10.8], [-1.6, 10.6], 0.3), b.step(booth, 1, 1.0), b.step(jeep, -1, 1.6), b.stand([7.6, 22.5, 5.2], 2.2, 'sniper'), b.step(jeep, 1, 3.0, 'heavy'),
    b.drop([10.3, 21, 2.6], [3.6, 21], 4.2), b.step(booth, 1, 5.2, 'bomber'),
  ]);
  const fork = b.put('forklift', -2.8, 27, 'b', [1.2, 2.2, 2.4], { c: '#f1c40f' });
  b.drum(-5.1, 25.4); b.drum(-5.1, 26.1); b.drum(-4.5, 25.7);
  b.stop({ at: [1.2, 7.5], via: [[0.8, 4]], look: [0, 28, 2.4] }, () => [
    b.door(w1, 0.3), b.door(w1, 1.1, 'thug', { tx: -2, out: 2 }), b.step(fork, 1, 1.8), b.stand([7.6, 23.5, 5.2], 2.4), b.door(w1, 3.2, 'heavy', { tx: 2 }),
    b.step(c31, -1, 4.0), b.step(fork, -1, 5.0), b.door(w1, 5.8, 'bomber', { tx: 1 }),
  ]);
  const cr = b.put('crates', 3.4, 33.6, 'f', [1.5, 1.15, 1.3]);
  b.stop({ at: [-0.6, 18], via: [[-0.8, 12]], look: [-1.5, 38, 2.6] }, () => {
    b.pickup(3.4, 33.6, 1.15, 'shotgun');
    return [
      b.run([-7.5, 37.5], [-3.4, 35.6], 0.4), b.pop(cr, -1, 1.0), b.run([-8, 38.5], [-1, 37.8], 1.8, 'bomber'), b.step(c31, -1, 2.4),
      b.run([-7.5, 39], [-4.2, 38.4], 3.2, 'heavy'), b.pop(cr, 1, 4.2), b.step(c31, -1, 5.0, 'bomber'),
    ];
  });
  b.put('sign', -4.4, 40.4, 'r', [1.6, 2.6, 0.1], { o: { arrow: 'l', text: 'WAREHOUSE' } });
  b.put('sign', 4.4, 40.4, 'l', [1.6, 2.6, 0.1], { o: { arrow: 'r', text: 'CONTAINERS' } });
  b.stop({ at: [0.2, 30.5], look: [0, 42.5, 2.2], travel: 1.8, choice: { left: 'b1', right: 'a1', labels: ['Warehouse 2', 'The containers'], at: [[-4.4, 40.4, 2.35], [4.4, 40.4, 2.35]] } });

  // ---- one way: the container yard
  b.stop({ id: 'a1', at: [9.6, 44.2], via: [[1.5, 36.5], [6.6, 44.2]], look: [32, 44.2, 2.6], title: 'The container yard' }, () => [
    b.peek([16.3, 38.8], [16.3, 43.2], 0.3), b.stand([27.5, 47.8, 2.6], 0.9, 'sniper'), b.peek([26, 38.8], [26, 43], 1.6), b.stand([41.5, 44.2, 5.2], 2.2, 'bomber'),
    b.peek([32.2, 38.8], [32.2, 43.4], 3.0, 'heavy'), b.drop([34, 47.8, 5.2], [33, 45.2], 3.8), b.run([20.5, 54], [20.5, 45.8], 4.6), b.peek([16.3, 38.8], [16.6, 43.6], 5.6),
  ]);
  const yfork = b.put('forklift', 21.4, 72, 'b', [1.2, 2.2, 2.4], { c: '#f1c40f' });
  b.drum(19.3, 70.6); b.drum(19.8, 71.1);
  b.stop({ at: [20.5, 49], via: [[20.5, 44.2]], look: [20.5, 70, 2.8] }, () => [
    b.peek([16.4, 67.7], [19.4, 67.7], 0.3), b.peek([24.4, 68.7], [21.6, 68.7], 0.9), b.stand([23.9, 63.5, 5.2], 1.6, 'bomber'), b.step(yfork, -1, 2.2), b.peek([16.4, 67.7], [19.6, 66.8], 2.8, 'heavy'),
    b.peek([24.4, 68.7], [21.8, 67.2], 3.6), b.run([20.5, 92], [20.6, 84.4], 4.4), b.drop([23.9, 81.5, 5.2], [19.4, 80], 5.4),
  ]);
  const qy1 = b.put('crates', 14.5, 94, 'f', [1.6, 1.15, 1.3]), qy2 = b.put('crates', 18.6, 98.5, 'f', [1.4, 1.15, 1.3]);
  b.stop({ at: [20.5, 84.4], via: [[19.8, 72]], look: [10, 102, 2.4] }, () => [
    b.pop(qy1, -1, 0.3), b.run([8, 100], [12.5, 93], 0.9), b.pop(qy2, 1, 1.5, 'sniper'), b.run([22, 104], [19.6, 95.4], 2.2, 'heavy'),
    b.walk([16, 99.5], [11, 100.5], 2.6), b.run([6, 101], [10.5, 96], 3.4, 'bomber'), b.pop(qy1, 1, 4.6),
  ]);
  b.stop({ id: 'a4', at: [7, 102], via: [[16, 96.4]], look: [-2, 124, 4.6], next: 'q1' });

  // ---- the other way: through Warehouse 2
  b.put('rack', -21.5, 48.5, 'r', [6, 4.2, 1.4]); b.put('rack', -21.5, 61.5, 'r', [8, 4.2, 1.4]);
  const hc1 = b.put('crates', -13, 57, 'f', [2.4, 1.15, 1.6]), hc2 = b.put('crates', -16.5, 55, 'f', [2.0, 1.15, 1.4]), hc3 = b.put('crates', -12.5, 65, 'f', [2.0, 1.15, 1.4]);
  const walk = b.put('catwalk', -24.6, 56, 'r', [26, 4.6, 1.6], { o: { at: 4.6 } });
  b.drum(-11.4, 58.4); b.drum(-12, 59);
  b.put('hanging', -16, 56, 'r', [20, 8.4, 16], { cover: false });
  b.put('forklift', -20, 63.6, 'r', [1.2, 2.2, 2.4], { c: '#e67e22' });
  b.stop({ id: 'b1', at: [-8.6, 48.4], via: [[-2.6, 40.6], [-3.4, 48], [-6.4, 48]], look: [-20, 62, 3.2], title: 'Warehouse 2' }, () => [
    b.pop(hc1, -1, 0.3), b.pop(hc2, 1, 1.0), b.peek([-21.5, 52.2], [-19, 53.4], 1.8), b.roof(walk, 4, 2.6, 'sniper', { back: 0.45 }), b.pop(hc1, 1, 3.4, 'heavy'),
    b.roof(walk, -1, 4.4, 'bomber', { back: 0.45 }), b.pop(hc2, -1, 5.4),
  ]);
  b.stop({ at: [-10.9, 60.2], via: [[-9.8, 54], [-10.4, 59]], look: [-18, 72, 2.8] }, () => {
    b.pickup(-12.5, 65, 1.15, 'magnum');
    return [
      b.pop(hc3, 0, 0.3), b.peek([-20.6, 66], [-18.6, 66.8], 0.9), b.run([-16, 73], [-15.6, 68.4], 1.5), b.roof(walk, 12, 2.1, 'sniper', { back: 0.45 }), b.run([-15, 74], [-13.4, 69], 2.8, 'heavy'),
      b.peek([-17.4, 72], [-16.6, 68.8], 3.6), b.pop(hc3, 1, 4.4, 'bomber'),
    ];
  });
  b.stop({ at: [-15.8, 77], via: [[-14.2, 63], [-15.8, 69.5]], look: [-6, 98, 2.4] }, () => [
    b.run([-4, 101], [-8, 94], 0.4), b.run([-2, 104], [-4.6, 96.5], 1.2), b.walk([-10, 101], [-13, 100], 1.8), b.run([2, 106], [-1.6, 98.4], 2.4, 'heavy'),
    b.run([-6, 106], [-10, 99], 3.4, 'bomber'), b.run([4, 104], [0.4, 96], 4.2),
  ]);
  b.stop({ id: 'b4', at: [7, 102], via: [[-14, 88], [-2, 98]], look: [-2, 124, 4.6], next: 'q1' });

  // ---- the quay under the cranes
  const truck = b.put('truck', -4, 114, 'r', [2.4, 3.0, 7.5], { c: '#c0392b', o: { load: 'crates' } });
  const qc = b.put('crates', 5.5, 116.5, 'f', [2.6, 1.15, 1.4]), qc2 = b.put('crates', -1, 121.5, 'f', [2.0, 1.15, 1.3]);
  b.drum(0.2, 120.4); b.drum(0.7, 120.9);
  const rail = 127.75;
  b.stop({ id: 'q1', at: [7, 103], look: [-2, 124, 4.6], travel: 1.2, title: 'The quay' }, () => [
    b.pop(qc, -1, 0.3), b.peek([-0.2, 115.4], [0.8, 115.4], 0.8), b.pop(qc, 1, 1.4),
    { t: 1.8, k: 'thug', at: b.P(-6, rail, deck), how: 'pop' }, b.peek([-0.2, 114.6], [1.2, 113.6], 2.6, 'heavy'), { t: 3.2, k: 'sniper', at: b.P(2, rail, deck), how: 'pop' }, b.pop(qc2, 0, 4.0, 'bomber'), b.pop(qc, -1, 4.8),
  ]);
  b.stop({ at: [2, 114.5], look: [-1, 132, 6], via: [[4, 108]] }, () => [
    { t: 0.3, k: 'thug', at: b.P(-8, rail, deck), how: 'pop' }, b.pop(qc2, -1, 1.0), { t: 1.9, k: 'bomber', at: b.P(6, rail, deck), how: 'pop' }, b.run([-0.6, 126.5, 5.8], [-3.6, 125.6, 3.6], 2.8),
    b.pop(qc2, 1, 3.8, 'heavy'), { t: 5.2, k: 'sniper', at: b.P(3, rail, deck), how: 'pop' },
  ]);
  void truck;
  // ---- on deck: Captain Lobo
  b.stop({ at: [8.6, 131.6, deck + 1.6], via: [[-8.6, 124.2], [-0.4, 126.8, deck + 1.6], [1, 129.3, deck + 1.6], [7.4, 129.3, deck + 1.6]], look: [24, 134.5, deck + 2.2], title: 'Captain Lobo' }, () => [
    { t: 1.0, k: 'boss', at: b.lp(house, 0, 0, 5 + 1.4), how: 'stand', name: 'Captain Lobo', spots: [b.lp(house, 0, 0, 5 + 1.4), b.behind(dcr, 0), b.lp(house, 2.5, 0, 5 + 1.6), b.behind(dcr2, 0)] },
    b.door(house, 3, 'thug', { tx: -1.5 }), b.pop(dcr, 1, 6), b.balc(house, 2, -2.5, 9, 'sniper'), b.door(house, 13, 'heavy', { tx: 2 }), b.pop(dcr2, -1, 17),
    b.balc(house, 1, 2.5, 21, 'bomber'), b.door(house, 26, 'thug', { tx: 1 }), b.balc(house, 2, -2.5, 31), b.pop(dcr, 1, 36),
    b.door(house, 41, 'heavy'), b.balc(house, 1, 2.5, 47, 'sniper'), b.pop(dcr2, 1, 53), b.door(house, 58, 'thug', { tx: -2 }),
  ]);

  return b.done();
}

/** Stage 3: Bichhu himself, in his tower. Across the plaza, through the glass lobby, then up by the lift
 *  to an office floor or by the fire stairs outside, and out onto the roof where his helicopter waits.
 *  Night. The plaza runs north (v) to the tower's front at v = 50. */
export function stage3(): StageDef {
  const b = new Builder('Scorpion Tower', 'Stage 3 · Scorpion Tower', 'Bichhu is in his tower, and his helicopter is waiting on the roof. Get up there before he gets away.', 'night', 'Bichhu');
  // ---- the ground: a road in front, the plaza, the lobby floor, the roof
  b.put('road', 0, -7, 'r', [14, 0, 120]);
  b.put('pave', 0, 0.8, 'r', [1.6, 0.15, 120]);
  b.put('stone', 0, 25, 'f', [64, 0.02, 48]);
  const H = 64, OY = 40;
  const tower = b.put('tower', 0, 65, 'b', [40, H, 30], { c: '#1d2a3a', o: { lobby: { x: 14, z0: -7, h: 7 }, office: { y: OY, h: 4 }, corridor: [6.5, 9.5], name: 'BICHHU TOWER' } });
  b.put('marble', 0, 61, 'f', [28, 0.03, 22]);
  b.put('carpet', 0, 65, 'f', [38, 0.03, 28], { y: OY });
  b.put('roofdeck', 0, 65, 'f', [39.4, 0.03, 29.4], { y: H });
  // the plaza: a fountain, planters, lamps, flags, a canopy over the doors, cars at the kerb
  const fountain = b.put('fountain', 0, 27, 'f', [7, 3.4, 7]);
  const pl = [b.put('planter', -7, 19, 'f', [4.4, 1.0, 1.4]), b.put('planter', 6, 19, 'f', [4.4, 1.0, 1.4]), b.put('planter', -13, 36, 'f', [4.4, 1.0, 1.4]), b.put('planter', 11, 37, 'f', [4.4, 1.0, 1.4])];
  for (const [u, v] of [[-17, 10], [17, 10], [-17, 30], [17, 30], [-6, 44], [6, 44]] as const) b.put('lamp', u, v, 'f', [0.3, 5, 0.3]);
  for (const u of [-24, -20, 20, 24]) b.put('flag', u, 46, 'b', [0.2, 11, 0.2]);
  const canopy = b.put('canopy', 0, 47, 'b', [20, 4.6, 6], { c: '#2c3e50' });
  const carA = b.put('car', -5.4, 42, 'r', [1.8, 1.45, 4.3], { c: '#111418' }), carB = b.put('car', 5.6, 41.6, 'l', [1.8, 1.45, 4.3], { c: '#1c1f24' });
  const booth = b.put('booth', 5, 12, 'b', [2.2, 2.6, 2.4], { c: '#d5d8dc' });
  // neighbours, lit up
  b.bldg(37, 62, 'l', 26, 9, { shop: false, d: 16, c: '#3b4a5a', plain: true, noTank: true });
  b.bldg(-37, 62, 'r', 26, 7, { shop: false, d: 16, c: '#4a3b4f', plain: true, noTank: true });
  b.bldg(-40, 20, 'r', 18, 5, { shop: true, sign: 'NIGHT CAFE', d: 14, c: '#4b4f56' }); b.bldg(40, 22, 'l', 20, 6, { shop: true, sign: 'CITY MALL', d: 14, c: '#3f4650' });
  // ---- the lobby: reception, pillars, lifts, a mezzanine, sofas and plants, glass at the front
  const desk = b.put('counter', 0, 64.5, 'b', [7, 1.1, 1.4], { c: '#5d4037' });
  const pil = [b.put('pillar', -7.5, 56.5, 'f', [1.2, 7, 1.2]), b.put('pillar', 7.5, 56.5, 'f', [1.2, 7, 1.2]), b.put('pillar', -7.5, 65, 'f', [1.2, 7, 1.2]), b.put('pillar', 7.5, 65, 'f', [1.2, 7, 1.2])];
  b.put('lifts', 0, 71.2, 'b', [28, 7, 1.6], { c: '#c9b79c', o: { doors: [-8, -3, 3, 8] } });
  const mez = b.put('catwalk', 0, 68.6, 'b', [28, 4.2, 2.2], { o: { at: 4.2, glass: true } });
  const sofa = b.put('sofa', -10.5, 60.5, 'r', [2.6, 0.8, 1.0], { c: '#7b241c' });
  b.put('plant', -12.6, 52, 'f', [1, 2.2, 1]); b.put('plant', 12.6, 52, 'f', [1, 2.2, 1]); b.put('plant', 4.2, 64.5, 'f', [0.8, 1.6, 0.8]);
  for (const [x0, x1] of [[-13.8, -9.4], [-9.0, -4.6], [-4.2, -2.1], [2.1, 4.2], [4.6, 9.0], [9.4, 13.8]] as const) b.prop('glass', b.P((x0 + x1) / 2, 50.1, 0.25), [x1 - x0, 6.4, 0.08]);
  // ---- the office floor (by the lift)
  const odesks: ReturnType<typeof b.put>[] = [];
  for (const [u, v] of [[-9, 55.5], [-4.5, 55.5], [6, 56], [12, 56], [-12, 74], [12, 74], [-14, 65.5], [14, 65.5]] as const) odesks.push(b.put('officedesk', u, v, Math.abs(v - 65.5) < 1 ? (u < 0 ? 'r' : 'l') : v < 65 ? 'f' : 'b', [2.8, 1.35, 1.6], { y: OY }));
  b.put('partition', 0, 53.8, 'f', [10, 1.5, 0.12], { y: OY });
  b.prop('glass', b.P(9.5, 60.5, OY + 0.05), [6, 2.7, 0.08]); b.prop('glass', b.P(-9.5, 60.5, OY + 0.05), [6, 2.7, 0.08]);
  const cab = [b.put('cabinet', -17.8, 61, 'r', [1.2, 1.9, 0.6], { y: OY }), b.put('cabinet', 17.8, 70, 'l', [1.2, 1.9, 0.6], { y: OY })];
  b.put('cooler', 4.6, 61.4, 'b', [0.4, 1.3, 0.4], { y: OY });
  // ---- the fire stairs up the east side, and the roof
  b.put('firestairs', 21.6, 65, 'l', [3.2, H, 18]);
  const hut = b.bldg(-14, 57.5, 'f', 6, 1, { shop: false, d: 5, c: '#566573', y: H, noTank: true, noParapet: true, plain: true });
  const ac = [b.put('acunit', -8.5, 66, 'f', [2.4, 1.1, 1.4], { y: H }), b.put('acunit', 7.5, 69.5, 'f', [2.4, 1.1, 1.4], { y: H }), b.put('acunit', 14, 70, 'f', [2.4, 1.1, 1.4], { y: H })];
  const tanks = [b.put('tank', -4.5, 68.4, 'f', [1.6, 1.8, 1.6], { y: H }), b.put('tank', 14, 74, 'f', [1.6, 1.8, 1.6], { y: H })];
  b.put('acunit', -6, 54, 'f', [2.4, 1.1, 1.4], { y: H }); b.put('acunit', 5, 54.5, 'f', [2.4, 1.1, 1.4], { y: H });
  b.put('helipad', 0, 71, 'f', [12, 0.02, 12], { y: H });
  const heli = b.put('heli', 1, 71.5, 'r', [2.4, 3.0, 11], { y: H, c: '#111' });
  b.put('mast', 17, 77, 'f', [0.5, 12, 0.5], { y: H });
  void tower; void sofa; void cab;

  // ================================================================ the rail
  b.stop({ at: [-3, -1.5], via: [[-34, -7], [-12, -7]], look: [0, 30, 4.4], travel: 5, title: 'Stage 3 · Scorpion Tower' }, () => [
    b.step(booth, -1, 0.3), b.pop(pl[0], 1, 1.0), b.pop(pl[1], -1, 1.6), b.step(fountain, -1, 2.2), b.pop(pl[0], -1, 3.0, 'heavy'), b.step(fountain, 1, 3.8), b.walk([-8, 24], [-11, 23.5], 0.6),
  ]);
  b.stop({ at: [2.5, 14], via: [[0, 6]], look: [-1, 40, 4.6] }, () => [
    b.step(fountain, -1, 0.3), b.roof(canopy, -6, 0.9, 'sniper'), b.step(fountain, 1, 1.5), b.pop(pl[2], 1, 2.2), b.roof(canopy, 5, 2.8, 'bomber'), b.pop(pl[3], -1, 3.6, 'heavy'), b.roof(canopy, 0, 4.6),
  ]);
  b.stop({ at: [-1.5, 31.5], via: [[-4.8, 24]], look: [0, 50, 3.2] }, () => [
    b.pop(carA, 1, 0.3), b.pop(carB, -1, 0.9), b.peek([-2.6, 54], [-1.2, 52.2], 1.6), b.pop(carA, 1, 2.4, 'heavy'), b.peek([2.6, 54], [1.4, 52.4], 3.0), b.pop(carB, -1, 3.8, 'bomber'), b.walk([-4, 39], [3, 39.5], 1.2),
  ]);
  b.stop({ at: [0.2, 53.2], via: [[0, 44.5], [0, 49]], look: [0, 68, 3.0], title: 'The lobby' }, () => {
    b.pickup(2.6, 64.5, 1.15, 'auto');
    return [
      b.pop(desk, -1, 0.3), b.step(pil[2], 1, 0.9), b.peek([-8, 71.4], [-8, 68.6], 1.5), b.roof(mez, -5, 2.1, 'sniper', { back: 0.5 }), b.peek([3, 71.4], [3, 68.6], 2.7, 'heavy'),
      b.pop(desk, 1, 3.4), b.roof(mez, 6, 4.0, 'bomber', { back: 0.5 }), b.hostage([-4.4, 62.6], 4.6),
    ];
  });
  b.stop({ at: [-4.6, 58.8], via: [[-3.4, 56]], look: [5, 70, 3.2] }, () => [
    b.step(pil[3], -1, 0.3), b.peek([8, 71.4], [8, 68.6], 0.9), b.roof(mez, 9, 1.5, 'sniper', { back: 0.5 }), b.pop(desk, 1, 2.2), b.peek([3, 71.4], [3.6, 68.4], 2.8, 'heavy'), b.step(pil[3], -1, 3.6, 'bomber'), b.roof(mez, 2, 4.4, 'thug', { back: 0.5 }),
  ]);
  b.put('sign', -3.6, 66.6, 'b', [1.4, 2.4, 0.1], { o: { arrow: 'l', text: 'LIFT' } });
  b.put('sign', 3.8, 66.6, 'b', [1.4, 2.4, 0.1], { o: { arrow: 'r', text: 'FIRE STAIRS' } });
  b.stop({ at: [0.4, 57.4], look: [0.2, 67, 2.6], travel: 1.6, choice: { left: 'b1', right: 'a1', labels: ['The lift', 'The fire stairs'], at: [[-3.6, 66.6, 2.15], [3.8, 66.6, 2.15]] } });

  // ---- one way: the fire stairs outside, past the office block next door
  const nb = b.objs.find((o) => o.k === 'house' && o.p[0] > 30 && -o.p[2] > 55)!, nbh = { obj: nb, box: { min: [0, 0, 0], max: [0, 0, 0] }, c: nb.p } as never;
  b.stop({ id: 'a1', at: [21.6, 61, 11.2], via: [[4, 58.2], [17.6, 58.2], [21.6, 58.2], [21.6, 62, 4.8], [21.6, 58.8, 8.0]], look: [30, 63, 12.4], title: 'The fire stairs' }, () => [
    b.balc(nbh, 3, 2, 0.4), b.balc(nbh, 4, -2, 1.0, 'sniper'), b.balc(nbh, 3, -3.5, 1.8), b.balc(nbh, 4, 2, 2.4), b.balc(nbh, 4, -3.5, 3.0, 'bomber'), b.balc(nbh, 3, -2, 3.6, 'heavy'), b.balc(nbh, 3, 2, 4.6),
  ]);
  b.stop({ at: [21.6, 67, 27.2], via: [[21.6, 70.4, 14.6], [21.6, 62, 17.8], [21.6, 69.4, 24]], look: [31, 60, 29.6] }, () => [
    b.roof(nbh, 4, 0.4), b.roof(nbh, -3, 1.0, 'sniper'), b.balc(nbh, 8, 1, 1.6), b.roof(nbh, 8, 2.2, 'heavy'), b.roof(nbh, 6, 2.8, 'bomber'), b.balc(nbh, 8, 6, 3.4), b.roof(nbh, 0, 4.2),
  ]);
  b.stop({ id: 'a3', at: [-12.6, 60.8, H + 1.6], look: [2, 72, H + 1.6], cut: true, next: 'r1' });

  // ---- the other way: up in the lift to an office floor
  b.stop({ id: 'b1', at: [1, 60.4, OY + 1.6], look: [-6, 52, OY + 1.4], cut: true, title: 'The 12th floor' }, () => [
    b.pop(odesks[1], 1, 0.3), b.pop(odesks[0], -1, 0.9), b.peek([-7.8, 57.6, OY], [-6.2, 56.8, OY], 1.5), b.pop(odesks[1], -1, 2.2, 'heavy'), b.peek([-2.2, 52.6, OY], [-2.2, 54.2, OY], 2.8), b.pop(odesks[0], 1, 3.6, 'bomber'), b.walk([-15, 53, OY], [-12, 52.6, OY], 0.6),
  ]);
  b.stop({ at: [5.6, 62.4, OY + 1.6], via: [[3.4, 60, OY + 1.6], [5.4, 60.2, OY + 1.6]], look: [13, 71, OY + 1.4] }, () => {
    b.pickup(12, 74, OY + 1.06, 'shotgun');
    return [
      b.pop(odesks[7], -1, 0.3), b.pop(odesks[5], -1, 1.2), b.step(cab[1], -1, 2.2), b.pop(odesks[5], 1, 3.2, 'heavy'), b.pop(odesks[7], -1, 4.4, 'bomber'),
    ];
  });
  b.stop({ id: 'b3', at: [-12.6, 60.8, H + 1.6], look: [2, 72, H + 1.6], cut: true, next: 'r1' });

  // ---- the roof
  b.stop({ id: 'r1', at: [-12.6, 60.8, H + 1.6], look: [2, 72, H + 1.6], travel: 0.6, title: 'The roof' }, () => [
    b.pop(ac[0], 1, 0.3), b.step(tanks[0], 1, 0.9), b.pop(ac[1], -1, 1.5), b.peek([1.6, 73.8, H], [5.2, 69.6, H], 2.2, 'heavy'), b.pop(ac[1], 1, 2.8), b.step(tanks[0], 1, 3.4, 'bomber'), b.pop(ac[0], -1, 4.2),
  ]);
  b.stop({ at: [12.4, 58.4, H + 1.6], via: [[-6, 61.2, H + 1.6], [6, 61.6, H + 1.6]], look: [-8, 65.5, H + 1.8] }, () => {
    b.pickup(-8.5, 66, H + 1.12, 'life');
    return [
      b.door(hut, 0.4), b.step(tanks[0], -1, 1.4), b.pop(ac[0], 1, 2.6), b.step(tanks[0], 1, 4.0, 'bomber'), b.door(hut, 5.2, 'heavy', { tx: -1.2 }),
    ];
  });
  b.stop({ at: [-7.6, 63.6, H + 1.6], via: [[4, 61.4, H + 1.6], [-4, 61.8, H + 1.6]], look: [3, 72, H + 2.2], title: 'Bichhu' }, () => [
    { t: 1.0, k: 'boss', at: b.P(-1.6, 66.4, H), how: 'stand', name: 'Bichhu', spots: [b.P(-1.6, 66.4, H), b.behind(ac[2], 0), b.P(5.4, 68.2, H), b.P(12.6, 72.6, H), b.P(2.6, 66.2, H)] },
    b.peek([1.6, 73.8, H], [5.6, 69.4, H], 3), b.pop(ac[1], 1, 6), b.step(tanks[1], -1, 9, 'heavy'), b.peek([1.6, 73.8, H], [6.0, 70.2, H], 13, 'bomber'), b.pop(ac[2], -1, 17), b.peek([1.6, 73.8, H], [5.6, 69.4, H], 21, 'sniper'),
    b.pop(ac[1], -1, 26, 'heavy'), b.step(tanks[1], -1, 31), b.peek([1.6, 73.8, H], [6.0, 70.2, H], 36, 'bomber'), b.pop(ac[2], 1, 41), b.peek([1.6, 73.8, H], [5.6, 69.4, H], 46, 'heavy'), b.pop(ac[1], 1, 52), b.step(tanks[1], -1, 58, 'bomber'),
  ]);
  void hut;
  return b.done();
}

export const STAGES: (() => StageDef)[] = [stage1, stage2, stage3];
