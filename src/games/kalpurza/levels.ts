/** Kalpurza's puzzles. Each carries its own solution (`plan`): "Show me" builds it, and the tests check
 *  that it works — also when every part stands a few centimetres off. */
import { read, readGoals, type Kind, type Level } from './engine';

const tray = (s: string): Level['tray'] => Object.fromEntries(s.split(/\s+/).filter(Boolean).map((q) => { const [k, n] = q.split(':'); return [k as Kind, +(n ?? 1)]; }));
const L = (name: string, hint: string, goals: string, parts: string, t: string, plan: string): Level => ({ name, hint, goals: readGoals(goals), parts: read(parts), tray: tray(t), plan: read(plan) });

export const LEVELS: Level[] = [
  L('Mind the gap', 'Drag the plank into the gap, then press Start.', 'in:1', 'ball 2 12; plank 3 10.6 -15; plank 12 6 -15; basket 18.4 0.65', 'plank:1', 'plank 7.4 8.4 -15'),
  L('There and back', 'Turn a plank with the round arrow.', 'in:1', 'ball 5 12.6; wall 5 3.2 3 0.3; basket 7.9 0.65', 'plank:2', 'plank 5.5 10 -30; plank 11 5 30'),
  L('Charpai', 'The charpai throws everything back up.', 'in:1', 'ball 2 12; plank 3 10.6 -15; wall 11.2 1.8 0.5 3.6; basket 13.6 0.65', 'cot:1', 'cot 8.6 0.35'),
  L('Conveyor', 'A belt carries things along. Turn it round to change its direction.', 'in:1', 'ball 18 12; wall 18 7 4 0.3; basket 10.5 0.65', 'belt:2', 'belt 18 7.5 180; belt 14 5 180'),
  L('All fall down', 'Two dominoes are missing.', 'in:1', 'ball 1.6 8; plank 2.6 6.4 -30; wall 9 4 10 0.3; domino 6.4 4.8; domino 7.2 4.8; domino 9.6 4.8; domino 10.4 4.8; domino 11.2 4.8; domino 12 4.8; ball 13.6 4.45; basket 15 0.65', 'domino:2', 'domino 8 4.8; domino 8.8 4.8'),
  L('Seesaw', 'When one end goes down fast, the other goes up fast.', 'ring:1', 'loha 6.4 10; ball 9.6 1.5; bell 4.6 6.8', 'seesaw:1', 'seesaw 8 0.55'),
  L('Wind', 'Balloons rise. Thorns pop them.', 'pop:1', 'balloon 5 2; wall 10 10 14 0.3; spike 15 8.9 90; wall 16 9 0.3 2', 'fan:1', 'fan 3 9.2 0'),
  L('Switch it on', 'Something must land on the switch.', 'lamp:1', 'ball 4 12.4; wall 4 5 5 0.3; wall 13.8 1 1.6 0.3; button 13.8 1.33 0 c1; lamp 18 4 0 c1', 'plank:1 curve:1', 'curve 4.4 6.4 0; plank 9 3.4 -15'),
  L('Burn the rope', 'A flame burns through rope.', 'ring:1', 'hang 8 11.5; plank 8.6 7 -30; bell 16.2 0.55; plank 12.4 3.6 -30', 'diya:1', 'diya 7.5 11.6'),
  L('Handle with care', 'A sutli bomb goes off when its fuse is lit, or when something hard hits it.', 'break:3', 'matka 10.2 0.42; matka 14.2 0.42; matka 12.2 2.57; wall 12.2 2 2 0.3', 'sutli:1 diya:1', 'sutli 12.2 0.36; diya 12.95 0.35'),
  L('Round the bend', 'A bend turns a fall into a run.', 'lamp:1', 'ball 4 12.4; wall 9.45 6 8.3 0.3; domino 11 6.8; domino 11.8 6.8; wall 14.8 2.2 1.6 0.3; button 14.8 2.53 0 c1; lamp 18 3 0 c1', 'curve:1 domino:2', 'curve 4.4 7.1 0; domino 12.6 6.8; domino 13.4 6.8'),
  L('Backboard', 'Two balls, two baskets.', 'in:2', 'ball 2 12; plank 3 10.6 -15; ball 22 12; plank 21 10.6 15; basket 10.6 0.65; basket 13.4 0.65; wall 12 5.6 0.3 4.2', 'cot:2', 'cot 7.4 3; cot 16.6 3'),
  L('Power cut', 'The red switch runs everything that is red.', 'in:1', 'belt 5 8 0 c1; wall 5 7.5 3 0.3; ball 5 8.6; basket 8.6 0.65; ball 20 12.5; wall 12.3 1 0.3 2; button 14 0.18 0 c1', 'plank:1', 'plank 20 9 30'),
  L('Upstairs', 'Balls can climb, too.', 'in:1', 'ball 2 10; wall 15.6 4.1 3 0.3; basket 15.6 4.9', 'cot:2', 'cot 2.2 0.6 -15; cot 8.2 2.7 -15'),
  L('Rocket science', 'A rocket flies where it points.', 'pop:2', 'balloon 4 9; wall 4 12 2 0.3; wall 3 11 0.3 2; wall 5 11 0.3 2; balloon 19 5; wall 19.5 6.4 3 0.3; wall 21 5.4 0.3 2; wall 9 4 2 0.3', 'rocket:2 diya:2', 'rocket 4 0.63 0; diya 4.8 0.35; rocket 9 5.2 -90; diya 7.9 4.6'),
  L('Iron will', 'Magnets pull iron, even from a distance.', 'ring:1', 'loha 4 6.5; wall 9 6 12 0.3; domino 8 6.8; domino 8.8 6.8; domino 9.6 6.8; domino 10.4 6.8; domino 11.2 6.8; domino 12 6.8; domino 12.8 6.8; ball 14.4 6.45; bell 16.1 0.55', 'magnet:1', 'magnet 7 8.4'),
  L('Weighing up', 'What goes down on one side comes up on the other.', 'in:1', 'loha 6.4 12.6; ball 9.6 4.2; wall 12.5 3 3 0.3; basket 12.5 3.8', 'taraju:1 plank:1', 'taraju 8 5 0; plank 9.9 9.6 45'),
  L('Chicken run', 'Hens run from bells and bangs, straight ahead.', 'lamp:1', 'ball 4 12; bell 4 5; button 15 0.18 0 c1; lamp 19 4 0 c1', 'hen:1', 'hen 6 0.45 0'),
  L('Sparks', 'A flint sparks when something hits it.', 'ring:1', 'ball 6.3 12.4; hang 7 6.6; ball 10.2 1.5; bell 4.6 3.2', 'flint:1 seesaw:1', 'flint 6.5 7.4; seesaw 8.6 0.55'),
  L('Demolition', 'One bang can lead to another.', 'break:4', 'ball 2 12; plank 3 10.6 -15; matka 7.3 0.42; matka 9.3 0.42; matka 12.9 0.42; matka 15.9 0.42', 'sutli:4', 'sutli 8.4 0.36; sutli 10.3 0.36; sutli 12 0.36; sutli 13.8 0.36'),
  L('Relay', 'One thing starts another.', 'pop:1', 'ball 2.4 12.4; belt 3.4 10.6; wall 12 12.2 10 0.3; balloon 9 8; spike 16 11.2 90; wall 17.2 11 0.3 2.4; wall 10.2 1.2 0.3 2.4; button 12.4 0.18 0 c1', 'plank:1 fan:1', 'plank 6.8 5.2 -15; fan 7.4 11.3 0 c1'),
  L('Good evening', 'Light all three lamps.', 'lamp:3', 'ball 2 12.4; ball 14.4 12.4; ball 16 12.4; button 7 0.18 0 c1; button 9.4 0.18 0 c2; button 21 0.18 0 c3; lamp 7 9 0 c1; lamp 10 9 0 c2; lamp 20 9 0 c3', 'plank:3', 'plank 2.4 5 -30; plank 14 5 30; plank 16.4 5 -30'),
  L('Alarm clock', 'Rockets make noise when they arrive.', 'in:1', 'rocket 3 0.63 0; bell 3 11; wall 9.4 6 8 0.3; ball 12.6 6.45; basket 15.8 0.65', 'diya:1 hen:1', 'diya 3.8 0.35; hen 7 6.6 0'),
  L('Floating', 'A light ball rides on the wind.', 'in:1', 'gend 4 12; wall 8.4 3.4 4 0.3; basket 12.4 0.65', 'fan:2', 'fan 4 0.8 90; fan 1.6 4.6 0'),
  L('Smash hit', 'Only something heavy breaks a pot.', 'break:2', 'hang 4 12; wall 8 1.6 0.3 3.2; matka 10 3.7; wall 10 3.15 0.9 0.2; matka 12.4 0.42; gend 14 12', 'diya:1 cot:1', 'diya 3.5 12.2; cot 4 0.6 -15'),
  L('Assembly line', 'Every ball starts the next belt.', 'in:1', 'belt 3 11.4; ball 3 11.9; button 6.1 8.68 0 c1; wall 6.1 8.35 2.4 0.3; ball 10 8.9; wall 10 7.95 3 0.3; button 13.1 5.48 0 c2; wall 13.1 5.15 2.4 0.3; ball 18.6 5.8; wall 18.6 4.85 3 0.3; basket 16 0.65', 'belt:2', 'belt 10 8.35 0 c1; belt 18.6 5.25 180 c2'),
  L('Diwali', 'One flame is enough.', 'pop:3', 'balloon 5 6; wall 5 8.2 3 0.3; balloon 12 9; wall 12 12.4 3 0.3; balloon 19 6; wall 19 8.2 3 0.3; wall 12 0.6 5 1.2', 'rocket:3 diya:1', 'rocket 12 1.85 0; rocket 10.4 2 45; rocket 13.4 2 -45; diya 11.4 1.5'),
  L('Domino day', 'Two rows, two directions.', 'ring:1', 'ball 2 12; plank 2.8 10.4 -30; wall 10 8 11 0.3; wall 4.65 8.4 0.3 0.6; domino 7 8.8; domino 7.8 8.8; domino 10.2 8.8; domino 11 8.8; domino 13.4 8.8; ball 15 8.45; wall 10 3 11 0.3; domino 12 3.8; domino 11.2 3.8; domino 8.8 3.8; domino 8 3.8; ball 6.4 3.45; bell 3.4 0.55', 'domino:6 plank:1', 'domino 8.6 8.8; domino 9.4 8.8; domino 11.8 8.8; domino 12.6 8.8; domino 10.4 3.8; domino 9.6 3.8; plank 16.2 4.6 30'),
  L('Hen and balloon', 'Ring, run, roll, blow, pop.', 'pop:1', 'ball 3 12.6; wall 8 5.6 7 0.3; ball 10.8 6.05; button 13.9 0.18 0 c1; wall 18.6 12.2 9 0.3; balloon 17.5 8; spike 22 11.2 90; wall 23 11 0.3 2.4', 'bell:1 hen:1 fan:1', 'bell 3 8; hen 6 6.17 0; fan 15.4 11.4 0 c1'),
  L('Kalpurza', 'All of it.', 'ring:1 lamp:1 pop:1', 'ball 2.3 12.6; hang 3 10; taraju 4.6 4.6; ball 6.2 3.8; bell 12.3 0.55; wall 14.4 0.3 0.3 0.6; button 20 0.18 0 c1; lamp 22 5 0 c1; wall 17.6 12.2 9 0.3; balloon 16 8; spike 21 11.2 90; wall 22 11 0.3 2.4', 'flint:1 plank:1 belt:1 hen:1 fan:1', 'flint 2.5 10.6; plank 6.5 8.6 45; belt 9.2 3.4; hen 16 0.45; fan 14.4 11.4 0 c1'),
];
