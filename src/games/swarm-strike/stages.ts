/** Swarm Strike — the five stages: where they are, how fast the ground scrolls, and the script of
 *  enemy waves. A wave is [time, enemy, movement, count, x, options]; an x below 0 means each one
 *  picks a random column. */
import type { FoeKind, ItemKind, Move, Theme } from './engine';

export type WaveDef = [t: number, k: FoeKind, mv: Move, n: number, x: number, o?: { y?: number; drop?: ItemKind; gap?: number; spd?: number; hold?: number; spread?: number }];
export interface StageDef { name: string; where: string; theme: Theme; scroll: number; length: number; waves: WaveDef[] }

export const STAGES: StageDef[] = [
  {
    name: 'Lunar Orbit', where: 'The swarm\'s scouts are massing behind the Moon.', theme: 'orbit', scroll: 30, length: 70,
    waves: [
      [1.5, 'drone', 'sweepL', 6, 60], [4.5, 'drone', 'sweepR', 6, 300], [8, 'drone', 'sine', 5, 100], [9.5, 'drone', 'sine', 5, 260],
      [13, 'carrier', 'down', 1, 180, { drop: 'P', spd: 34 }], [16, 'wasp', 'dive', 4, -1], [19, 'drone', 'vee', 7, 180],
      [22.5, 'beetle', 'down', 2, 180, { spread: 150, spd: 45 }], [25, 'drone', 'sideL', 6, 0, { y: 90 }], [27, 'drone', 'sideR', 6, 0, { y: 150 }],
      [30, 'wasp', 'chase', 5, -1], [33, 'carrier', 'down', 1, 90, { drop: 'S', spd: 34 }], [35, 'drone', 'sweepL', 8, 40], [38, 'drone', 'sweepR', 8, 320],
      [41, 'beetle', 'hover', 3, 180, { y: 110, hold: 4, spread: 110 }], [46, 'wasp', 'dive', 6, -1], [49, 'drone', 'vee', 9, 120], [51, 'drone', 'vee', 9, 240],
      [54, 'carrier', 'down', 1, 270, { drop: 'P', spd: 34 }], [56, 'mantis', 'hover', 1, 180, { y: 120, hold: 5 }], [60, 'drone', 'sine', 8, 70], [61, 'drone', 'sine', 8, 290],
      [64, 'wasp', 'chase', 6, -1], [67, 'beetle', 'down', 3, 180, { spread: 110, spd: 50 }],
    ],
  },
  {
    name: 'Asteroid Belt', where: 'Their warships hide among the rocks.', theme: 'belt', scroll: 40, length: 78,
    waves: [
      [1.5, 'drone', 'vee', 7, 180], [4, 'beetle', 'down', 2, 180, { spread: 160, spd: 45 }], [7, 'wasp', 'dive', 5, -1], [10, 'drone', 'sweepL', 8, 50], [12, 'drone', 'sweepR', 8, 310],
      [15, 'carrier', 'down', 1, 180, { drop: 'L', spd: 32 }], [18, 'mantis', 'hover', 2, 180, { y: 110, hold: 4, spread: 160 }], [23, 'drone', 'sideL', 7, 0, { y: 80 }], [24, 'drone', 'sideR', 7, 0, { y: 140 }],
      [27, 'wasp', 'chase', 6, -1], [30, 'beetle', 'hover', 3, 180, { y: 100, hold: 4, spread: 120 }], [35, 'drone', 'sine', 6, 80], [35.5, 'drone', 'sine', 6, 180], [36, 'drone', 'sine', 6, 280],
      [40, 'carrier', 'down', 1, 100, { drop: 'P', spd: 32 }], [42, 'spider', 'hover', 1, 260, { y: 130, hold: 5 }], [47, 'wasp', 'dive', 8, -1], [50, 'drone', 'vee', 9, 180],
      [53, 'mantis', 'hover', 1, 90, { y: 120, hold: 4 }], [55, 'mantis', 'hover', 1, 270, { y: 120, hold: 4 }], [59, 'carrier', 'down', 1, 260, { drop: 'M', spd: 32 }],
      [62, 'drone', 'sweepL', 10, 40], [64, 'drone', 'sweepR', 10, 320], [67, 'beetle', 'down', 4, 180, { spread: 90, spd: 55 }], [71, 'wasp', 'chase', 8, -1],
      [75, 'spider', 'hover', 2, 180, { y: 120, hold: 4, spread: 160 }],
    ],
  },
  {
    name: 'Hive Moon', where: 'The surface is crawling with their gun nests.', theme: 'moon', scroll: 34, length: 86,
    waves: [
      [1.5, 'turret', 'ground', 3, 180, { spread: 120 }], [3, 'drone', 'sweepL', 8, 50], [6, 'drone', 'sweepR', 8, 310], [9, 'turret', 'ground', 2, 180, { spread: 180 }], [10, 'wasp', 'dive', 6, -1],
      [13, 'carrier', 'down', 1, 180, { drop: 'P', spd: 30 }], [16, 'beetle', 'hover', 3, 180, { y: 100, hold: 4, spread: 120 }], [20, 'turret', 'ground', 4, 180, { spread: 90 }], [21, 'drone', 'vee', 9, 180],
      [25, 'spider', 'hover', 2, 180, { y: 120, hold: 5, spread: 170 }], [30, 'wasp', 'chase', 8, -1], [33, 'drone', 'sideL', 8, 0, { y: 70 }], [34, 'drone', 'sideR', 8, 0, { y: 130 }],
      [37, 'carrier', 'down', 1, 100, { drop: 'S', spd: 30 }], [38, 'carrier', 'down', 1, 260, { drop: 'L', spd: 30 }], [44, 'juggernaut', 'hover', 1, 180, { y: 105, hold: 40 }],
      [46, 'turret', 'ground', 3, 180, { spread: 130 }], [50, 'mantis', 'hover', 2, 180, { y: 110, hold: 4, spread: 170 }], [54, 'drone', 'sine', 7, 70], [54.5, 'drone', 'sine', 7, 290],
      [58, 'wasp', 'dive', 8, -1], [61, 'turret', 'ground', 4, 180, { spread: 80 }], [63, 'beetle', 'down', 4, 180, { spread: 90, spd: 50 }], [67, 'carrier', 'down', 1, 180, { drop: 'P', spd: 30 }],
      [70, 'spider', 'hover', 3, 180, { y: 110, hold: 4, spread: 120 }], [75, 'drone', 'sweepL', 10, 40], [77, 'drone', 'sweepR', 10, 320], [80, 'wasp', 'chase', 10, -1], [83, 'mantis', 'hover', 1, 180, { y: 120, hold: 4 }],
    ],
  },
  {
    name: 'The Burrows', where: 'Down the tunnels towards the nest.', theme: 'burrow', scroll: 46, length: 90,
    waves: [
      [1.5, 'drone', 'vee', 9, 180], [4, 'mantis', 'hover', 2, 180, { y: 110, hold: 4, spread: 170 }], [8, 'wasp', 'chase', 8, -1], [11, 'turret', 'ground', 4, 180, { spread: 90 }],
      [12, 'drone', 'sweepL', 10, 40], [14, 'drone', 'sweepR', 10, 320], [17, 'carrier', 'down', 1, 180, { drop: 'P', spd: 30 }], [19, 'spider', 'hover', 2, 180, { y: 110, hold: 5, spread: 170 }],
      [24, 'beetle', 'down', 5, 180, { spread: 70, spd: 50 }], [28, 'wasp', 'dive', 10, -1], [31, 'drone', 'sideL', 8, 0, { y: 70 }], [31.5, 'drone', 'sideR', 8, 0, { y: 120 }], [32, 'drone', 'sideL', 8, 0, { y: 170 }],
      [36, 'carrier', 'down', 1, 90, { drop: 'M', spd: 30 }], [37, 'carrier', 'down', 1, 270, { drop: 'shield', spd: 30 }], [41, 'mantis', 'hover', 3, 180, { y: 110, hold: 4, spread: 120 }],
      [46, 'turret', 'ground', 5, 180, { spread: 70 }], [47, 'drone', 'sine', 8, 80], [47.5, 'drone', 'sine', 8, 280], [52, 'spider', 'hover', 3, 180, { y: 120, hold: 4, spread: 120 }],
      [57, 'wasp', 'chase', 10, -1], [60, 'beetle', 'hover', 4, 180, { y: 100, hold: 4, spread: 90 }], [65, 'carrier', 'down', 1, 180, { drop: 'P', spd: 30 }], [68, 'drone', 'vee', 11, 120], [70, 'drone', 'vee', 11, 240],
      [73, 'mantis', 'hover', 2, 180, { y: 110, hold: 5, spread: 180 }], [78, 'wasp', 'dive', 12, -1], [82, 'spider', 'hover', 2, 180, { y: 120, hold: 4, spread: 170 }], [86, 'beetle', 'down', 5, 180, { spread: 70, spd: 55 }],
    ],
  },
  {
    name: "Queen's Nest", where: 'The heart of the swarm. End it here.', theme: 'nest', scroll: 26, length: 94,
    waves: [
      [1.5, 'drone', 'sweepL', 10, 40], [3.5, 'drone', 'sweepR', 10, 320], [6, 'spider', 'hover', 2, 180, { y: 110, hold: 4, spread: 170 }], [10, 'turret', 'ground', 4, 180, { spread: 90 }],
      [11, 'wasp', 'chase', 10, -1], [15, 'carrier', 'down', 1, 180, { drop: 'P', spd: 28 }], [17, 'mantis', 'hover', 3, 180, { y: 110, hold: 4, spread: 120 }], [22, 'beetle', 'down', 5, 180, { spread: 70, spd: 52 }],
      [26, 'drone', 'vee', 11, 100], [27, 'drone', 'vee', 11, 260], [31, 'wasp', 'dive', 12, -1], [35, 'carrier', 'down', 1, 90, { drop: 'bomb', spd: 28 }], [36, 'carrier', 'down', 1, 270, { drop: 'L', spd: 28 }],
      [40, 'spider', 'hover', 3, 180, { y: 120, hold: 4, spread: 120 }], [46, 'juggernaut', 'hover', 1, 180, { y: 105, hold: 40 }], [48, 'turret', 'ground', 5, 180, { spread: 70 }],
      [52, 'drone', 'sideL', 9, 0, { y: 70 }], [52.5, 'drone', 'sideR', 9, 0, { y: 120 }], [56, 'mantis', 'hover', 3, 180, { y: 110, hold: 4, spread: 120 }], [61, 'wasp', 'chase', 12, -1],
      [65, 'carrier', 'down', 1, 180, { drop: 'P', spd: 28 }], [67, 'beetle', 'hover', 5, 180, { y: 100, hold: 4, spread: 70 }], [72, 'spider', 'hover', 2, 180, { y: 120, hold: 5, spread: 170 }],
      [77, 'drone', 'sine', 9, 70], [77.5, 'drone', 'sine', 9, 180], [78, 'drone', 'sine', 9, 290], [82, 'turret', 'ground', 5, 180, { spread: 70 }], [84, 'wasp', 'dive', 14, -1],
      [88, 'mantis', 'hover', 2, 180, { y: 115, hold: 4, spread: 180 }], [91, 'carrier', 'down', 1, 180, { drop: 'shield', spd: 28 }],
    ],
  },
];
