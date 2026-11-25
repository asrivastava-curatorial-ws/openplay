/** Brick Blitz board set. Each board is 14 bricks wide. Rows written with 7 characters are mirrored
 *  to make a symmetric 14-wide row; 14-character rows are used as they are.
 *
 *  .  empty            r o y g c b p m w k l  plain bricks (red orange yellow green cyan blue
 *  2 3 4  multi-hit (that many hits)           purple magenta white brown lime)
 *  #  unbreakable      *  explosive            ?  invisible until hit */
export interface Board { name: string; rows: string[] }
const B = (name: string, ...rows: string[]): Board => ({ name, rows });

export const BOARDS: Board[] = [
  B('First Light', '.......', 'rrrrrrr', 'ooooooo', 'yyyyyyy', 'ggggggg', 'ccccccc', 'bbbbbbb'),
  B('Pyramid', '......y', '.....yo', '....yor', '...yorr', '..yor*r', '.yorrrr', 'yorrrrr', '2222222'),
  B('Heart', '.......', '..mmm..', '.mmmmm.', 'mmmmmmm', 'mmmm*mm', 'mmmmmmm', '.mmmmmm', '..mmmmm', '...mmmm', '....mmm', '.....mm', '......m'),
  B('Space Critter', '..g....', '...g...', '..ggggg', '.gg*ggg', 'ggggggg', 'g.ggggg', 'g.g....', '...gg..'),
  B('Checkers', 'b2b2b2b', '2b2b2b2', 'b2b2b2b', '2b2b2b2', 'b2b2b2b', '2b2b2b2'),
  B('Chain Reaction', 'ooooooo', 'o*o*o*o', 'ooooooo', 'y*y*y*y', 'yyyyyyy', '*.*.*.*', 'rrrrrrr'),
  B('Kite Festival', '......o', '.....oo', '....ooo', '...oooo', '..ooo*w', '.oooooo', '..rrrrr', '...rrrr', '....rrr', '.....rr', '......r', '......y', '......y'),
  B('Fortress', '##.##..', '#yyyyyy', '#y33333', '#y3****', '#y33333', '#yyyyyy', '###....'),
  B('Rocket', '......w', '.....ww', '.....22', '....2c2', '....222', '....222', '...r222', '..rr222', '..r.222', '.....oo', '.....*y'),
  B('Ghost Lights', 'ccccccc', '???????', 'ppppppp', '???????', 'ccccccc', '???????', 'ppppppp'),
  B('Diamond', '......w', '.....wc', '....wcb', '...wcbp', '..wcbpm', '.wcbpm*', '..wcbpm', '...wcbp', '....wcb', '.....wc', '......w'),
  B('Steel Gates', '#.#.#.#', '#y#g#c#', '#y#g#c#', '#y#g#c#', '#3#3#3#', '.......', 'bbbbbbb', 'bbbbbbb'),
  B('Lotus', '......p', '.....pp', '..p..pm', '..pp.pm', '...ppmm', 'm..pmmy', 'mm.pmyy', '.mmmmyy', '..mmmmm', 'ggggggg', '.g.g..g'),
  B('Smiley', '...yyyy', '.yyyyyy', 'yyy*yyy', 'yyy*yyy', 'yyyyyyy', 'y*yyyyy', 'yy*yyyy', '.yy****', '..yyyyy', '....yyy'),
  B('Gold Bars', '4444444', '.......', '3333333', '3333333', '.......', '2222222', '2222222', '2222222'),
  B('Tiger', 'okokoko', 'okokoko', 'kokokok', 'kokokok', 'okokoko', 'okokoko', 'kokokok', 'kokokok'),
  B('Target', 'rrrrrrr', 'r......', 'r.wwwww', 'r.w....', 'r.w.rrr', 'r.w.r**', 'r.w.rrr', 'r.w....', 'r.wwwww', 'r......', 'rrr....'),
  B('Spiral',
    'bbbbbbbbbbbbbb', '.............b', 'pppppppppppp.b', 'p..........p.b', 'p.mmmmmmmm.p.b', 'p.m....*.m.p.b',
    'p.m.mmmm.m.p.b', 'p.m......m.p.b', 'p.mmmmmmmm.p.b', 'p..........p.b', 'pppppppppppp.b', '.............b'),
  B('Ghost Ship', '......#', '.....??', '....???', '...?ccc', '..??ccc', '.??cccc', '###########...', '.#22222222#...', '..#222222#....'),
  B('Lime Lattice', 'l.l.l.l', '.l.l.l.', 'l*l.l*l', '.l.l.l.', 'l.l.l.l', '.l.l.l.', 'l.l*l.l', '.l.l.l.'),
  B('Starburst', '*......', '.*....y', '..*..yy', '...*yyy', 'yyy*yyy', '...*yyy', '..*..yy', '.*....y', '*......'),
  B('Bricklayer', 'kkkkkkk', 'k3k3k3k', 'kkkkkkk', '3k3k3k3', 'kkkkkkk', 'k3k3k3k', 'kkkkkkk'),
  B('Nebula', '???????', 'p?p?p?p', '?m?m?m?', 'b?b?b?b', '?c?c?c?', 'w?w?w?w', '???????'),
  B('Last Stand', '#######', '#?3*3?#', '#3***3#', '#?3*3?#', '#.....#', '#bbbbbb', '##....#', '...2222'),
];
export const COLORS: Record<string, string> = {
  r: '#e5534b', o: '#f0883e', y: '#e3b341', g: '#3fb950', c: '#39c5cf', b: '#4493f8', p: '#a371f7', m: '#db61a2', w: '#d0d7de', k: '#9c6b3f', l: '#a3e635',
};
/** expand mirrored rows to the full 14 columns */
export const rowsOf = (b: Board) => b.rows.map((r) => (r.length === 7 ? r + [...r].reverse().join('') : r.padEnd(14, '.').slice(0, 14)));
