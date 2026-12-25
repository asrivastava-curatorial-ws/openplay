/** Tilism — the fort. One character is one cell: _ floor, # wall, = loose floor, ^ spikes, x blades, S start,
 *  Z way out, z its plate, A–C gates that close again, D–F gates that stay open, a–f their plates, 1–5 guards,
 *  ~ a floor that only shows in the light of her lamp, p P q l draughts and oil, s sword,
 *  t torch, | pillar, w window. `plan` is a way through (see Plan in engine.ts), checked by the tests. */
import type { Level } from './engine';

export const LEVELS: Level[] = [
  { name: 'Awake', hint: 'Find the way out before the lamp burns down.', look: 0, plan: 'W J1 J1 U J3 U J1 J1 1 J1 E', notes: [[4, 2, '◀ ▶ run. Let go early: she needs a step to stop.'], [7, 2, 'Hold ▶ and press ▲ to jump across.'], [10, 2, 'Stand below a ledge and press ▲. Press ▲ again to pull yourself up.'], [19, 0, '▲ while running is a long leap.'], [25, 0, 'At an edge, ▼ climbs down. Press ▼ again to let go.'], [30, 2, '▲ in front of an open door takes you out.']], rows: [
    '#                ___t______         #',
    '#          _____t##########_        #',
    '#S_t____ __######        ##_____t_Z_#',
    '########_########        ############'] },
  { name: 'The sword in the dust', hint: 'A sentry of baked clay guards the way out.', look: 0, plan: 'J2 U U J3 J2 T G J1 U J4 H H J1 J2 T J5 J5 J1 E', notes: [[15, 1, 'A plate opens the gate with the same jewel, for a while.'], [20, 2, 'In a fight: ● strikes, ▲ parries, ◀ ▶ step back and forth.']], rows: [
    '#    __t________                    #',
    '#s_t_###### __a__      ___t___      #',
    '######Z_t_S_______A___t___1_a__z_####',
    '#####################################'] },
  { name: 'Loose stones', hint: 'Some floors only look like floors.', look: 0, plan: 'J2 U J1 J2 J2 J3 2 T 2 J5 J3 J1 J3 E', rows: [
    '#                                  #',
    '#     _t_=======_t_                #',
    '#S_t__###^^^b^^^####__  __t____    #',
    '######################p_#######__  #',
    '#Z_t_B________1________________t___#',
    '####################################'] },
  { name: 'Teeth', hint: 'Slowly, or not at all.', look: 0, plan: '3 W W W W W W W W W H 3 U J4 J1 J1 D B J1 J2 J1 J1 J5 E', notes: [[4, 2, 'Hold ● and walk: careful steps are safe between spikes.']], rows: [
    '#                                    #',
    '#             ___t____               #',
    '#S_t_^^^^^_____#######_t__x__x__     #',
    '################################__   #',
    '#Z_t____p___2________z_________t_____#',
    '######################################'] },
  { name: 'The race', hint: 'This gate will not wait.', look: 1, plan: 'J1 J2 J1 J3 U J3 H T H J2 J4 J4 J5 E', rows: [
    '#                                     #',
    '#S_t__|__                  __A___     #',
    '#########_____a_  __|__  __######_t__ #',
    '################^^#####^^#########  __#',
    '#Z_t__2_____l_______p______z_______t__#',
    '#######################################'] },
  { name: 'Three jewels', hint: 'Each jewel opens the way to the next.', look: 1, plan: 'W J3 T J1 U 2 U J1 J1 T J1 J3 J1 U W J5 T J1 J1 H J1 J1 J1 E', rows: [
    '#_e__t_D______        ____t__E__f_ #',
    '#######_|____ ___  ___|###########_#',
    '#Z_t_F_______|_S_|_____d___t_2____ #',
    '####################################'] },
  { name: 'The well', hint: 'It is a long way down. Let go only when you see the floor.', look: 1, plan: 'J1 D B T 2 D B D B D B J1 T J3 J1 E', rows: [
    '#S_t___         #',
    '######     ____ #',
    '#     ___       #',
    '#____      ___t_#',
    '#      =_=      #',
    '#  t___     ^^^ #',
    '#^^      ___#####',
    '#Z_t___3______z_#',
    '#################'] },
  { name: 'What the lamp shows', hint: 'Not everything here is seen at first.', look: 2, plan: 'J4 H U J1 J1 H D B T W W W W W W W W W W W W W H T J3 J3 J5 J4 E', notes: [[5, 2, 'The fort hides what it does not want found. Hold your lamp close.']], rows: [
    '#                                   #',
    '#            __w__          __w__   #',
    '#S_w__   ~~~~     __  ~~~~~      __ #',
    '######^^^^^^^^^^^^^^^^^^^^^^^^^^^^  #',
    '#Z_w___3_______P___________z__w____ #',
    '#####################################'] },
  { name: 'The broken stair', hint: 'Up.', look: 2, plan: 'J2 U U J2 U J4 H U U J2 J2 T J1 U U 2 U J1 E', rows: [
    '#Z_w___          #',
    '#      _=_       #',
    '#         ___    #',
    '# ___   ~~~  _4z #',
    '#t               #',
    '# _^__   ==___   #',
    '#       ___   ___#',
    '#   ____         #',
    '#S_w_____t_______#',
    '##################'] },
  { name: 'The Keeper', hint: 'He has kept this fort for a thousand years. He is not tired.', look: 2, plan: 'J3 J3 J5 J3 1 E', rows: [
    '#                                  #',
    '#      __w__             __w__     #',
    '#S_w_P|_____l__x_x_____5____|___z_Z#',
    '####################################'] },
];
