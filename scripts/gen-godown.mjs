// Generates the Godown (Sokoban) levels: rooms built from 3×3 blocks, goals placed at random, then a
// breadth-first search of "pulls" back from every solved position finds the start that takes the most
// pushes to solve. Every level is solvable by construction; the push count is the optimum.
// Usage: node scripts/gen-godown.mjs [seed] > /tmp/godown.txt
const BLOCKS = [
  ['   ', '   ', '   '], ['#  ', '   ', '   '], ['## ', '   ', '   '], ['###', '   ', '   '], ['#  ', '#  ', '   '],
  [' # ', '   ', '   '], ['## ', '#  ', '   '], ['# #', '   ', '   '], ['   ', ' # ', '   '], ['## ', '## ', '   '],
  ['#  ', ' # ', '  #'], [' # ', ' # ', '   '], ['###', '#  ', '#  '], ['#  ', '   ', '  #'], ['   ', '   ', '   '],
];
let S = +(process.argv[2] ?? 1) >>> 0;
const rnd = () => { let t = (S = (S + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const rot = (b) => [0, 1, 2].map((r) => [0, 1, 2].map((c) => b[2 - c][r]).join(''));
const flip = (b) => b.map((r) => [...r].reverse().join(''));

function room(bw, bh) {
  const w = bw * 3 + 2, h = bh * 3 + 2, g = Array.from({ length: h }, () => Array(w).fill('#'));
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    let b = pick(BLOCKS);
    for (let k = Math.floor(rnd() * 4); k > 0; k--) b = rot(b);
    if (rnd() < 0.5) b = flip(b);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) g[1 + by * 3 + r][1 + bx * 3 + c] = b[r][c];
  }
  return g;
}
const D4 = [[0, 1], [1, 0], [0, -1], [-1, 0]];
function analyse(g) {
  const h = g.length, w = g[0].length, cells = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g[y][x] !== '#') cells.push([x, y]);
  if (!cells.length) return null;
  // the biggest connected floor region becomes the room; the rest is filled in
  const seen = new Set(), regions = [];
  for (const [x, y] of cells) {
    const k = y * w + x; if (seen.has(k)) continue;
    const reg = [], q = [[x, y]]; seen.add(k);
    while (q.length) { const [a, b] = q.pop(); reg.push([a, b]); for (const [dx, dy] of D4) { const nx = a + dx, ny = b + dy, nk = ny * w + nx; if (g[ny][nx] !== '#' && !seen.has(nk)) { seen.add(nk); q.push([nx, ny]); } } }
    regions.push(reg);
  }
  regions.sort((a, b) => b.length - a.length);
  const keep = new Set(regions[0].map(([x, y]) => y * w + x));
  for (const [x, y] of cells) if (!keep.has(y * w + x)) g[y][x] = '#';
  return regions[0];
}
function tooOpen(g) {
  const h = g.length, w = g[0].length;
  for (let y = 0; y + 3 <= h; y++) for (let x = 0; x + 4 <= w; x++) {
    let ok = true; for (let r = 0; r < 3 && ok; r++) for (let c = 0; c < 4; c++) if (g[y + r][x + c] === '#') { ok = false; break; }
    if (ok) return true;
  }
  for (let y = 0; y + 4 <= h; y++) for (let x = 0; x + 3 <= w; x++) {
    let ok = true; for (let r = 0; r < 4 && ok; r++) for (let c = 0; c < 3; c++) if (g[y + r][x + c] === '#') { ok = false; break; }
    if (ok) return true;
  }
  return false;
}

/** reverse search from every solved position; returns the start needing the most pushes */
function search(g, goals, maxStates) {
  const h = g.length, w = g[0].length, N = w * h;
  const floor = new Uint8Array(N); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g[y][x] !== '#') floor[y * w + x] = 1;
  const dirs = [1, w, -1, -w];
  const reach = (boxes, p) => {
    const occ = new Uint8Array(N); for (const b of boxes) occ[b] = 1;
    const seen = new Uint8Array(N), out = [p]; seen[p] = 1;
    for (let i = 0; i < out.length; i++) for (const d of dirs) { const n = out[i] + d; if (floor[n] && !occ[n] && !seen[n]) { seen[n] = 1; out.push(n); } }
    return { out, seen, occ };
  };
  const key = (boxes, p) => boxes.join(',') + ':' + p;
  const start = goals.slice().sort((a, b) => a - b), states = new Map(), queue = [];
  // every separate pocket the keeper can stand in around the solved boxes is a start of the search
  const occ0 = new Uint8Array(N); for (const b of start) occ0[b] = 1;
  const done = new Uint8Array(N);
  for (let c = 0; c < N; c++) if (floor[c] && !occ0[c] && !done[c]) {
    const r = reach(start, c); for (const x of r.out) done[x] = 1;
    const p = Math.min(...r.out), k = key(start, p);
    if (!states.has(k)) { states.set(k, { d: 0, par: null, box: -1, dir: -1 }); queue.push([start, p, k]); }
  }
  let best = null;
  for (let qi = 0; qi < queue.length; qi++) {
    const [boxes, p, k] = queue[qi], st = states.get(k);
    if (!best || st.d > states.get(best[2]).d) best = queue[qi];
    if (states.size > maxStates) return null;
    const { out, occ } = reach(boxes, p);
    for (const P of out) for (let di = 0; di < 4; di++) {
      const d = dirs[di], b = P + d, back = P - d;
      if (!occ[b] || !floor[back] || occ[back]) continue;
      const nb = boxes.map((x) => (x === b ? P : x)).sort((a, c) => a - c);
      const r2 = reach(nb, back), np = Math.min(...r2.out), nk = key(nb, np);
      if (states.has(nk)) continue;
      // remembered for the replay: the box now at P is pushed in direction di to b in the forward game
      states.set(nk, { d: st.d + 1, par: k, box: P, dir: di, keeper: back });
      queue.push([nb, np, nk]);
    }
  }
  return { best, states, w, h, floor, dirs };
}
/** the forward solution (box cells and directions) from the chosen start, and how many runs of one box in one direction it has */
function lines(res) {
  const { best, states } = res;
  let k = best[2], pushes = [];
  while (states.get(k).par) { const s = states.get(k); pushes.push([s.box, s.dir]); k = s.par; }
  // follow the boxes as they move so a run of the same box can be recognised
  let runs = 0, changes = 0, lastBox = -1, lastDir = -1;
  const pos = new Map();
  let id = 0;
  for (const [cell, dir] of pushes) {
    let who = pos.get(cell); if (who === undefined) who = id++;
    pos.delete(cell); pos.set(cell + res.dirs[dir], who);
    if (who !== lastBox || dir !== lastDir) runs++;
    if (who !== lastBox) changes++;
    lastBox = who; lastDir = dir;
  }
  // the moves in the usual notation: lowercase walks, uppercase pushes (r d l u)
  const { floor, w, dirs } = res, N = floor.length, LET = 'rdlu';
  let boxes = best[0].slice(), keeper = states.get(best[2]).keeper ?? best[1], sol = '';
  k = best[2];
  while (states.get(k).par) {
    const s = states.get(k), occ = new Uint8Array(N); for (const b of boxes) occ[b] = 1;
    const prev = new Int32Array(N).fill(-2); prev[keeper] = -1;
    const q = [keeper];
    for (let i = 0; i < q.length && prev[s.keeper] === -2; i++) for (let di = 0; di < 4; di++) { const n = q[i] + dirs[di]; if (floor[n] && !occ[n] && prev[n] === -2) { prev[n] = q[i]; q.push(n); } }
    let walk = '', c = s.keeper;
    while (prev[c] !== -1) { const p = prev[c]; walk = LET[dirs.indexOf(c - p)] + walk; c = p; }
    sol += walk + LET[s.dir].toUpperCase();
    boxes = boxes.map((b) => (b === s.box ? s.box + dirs[s.dir] : b));
    keeper = s.box; k = s.par;
  }
  return { pushes: pushes.length, runs, changes, sol, keeper: states.get(best[2]).keeper ?? best[1] };
}
function render(g, boxes, goals, keeper) {
  const h = g.length, w = g[0].length, out = g.map((r) => r.slice());
  const isB = new Set(boxes), isG = new Set(goals);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x; if (out[y][x] === '#') continue;
    out[y][x] = isB.has(k) ? (isG.has(k) ? '*' : '$') : k === keeper ? (isG.has(k) ? '+' : '@') : isG.has(k) ? '.' : ' ';
  }
  // only walls that touch the room are kept
  const near = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && xx >= 0 && yy < h && xx < w && out[yy][xx] !== '#' && out[yy][xx] !== '-') return true; } return false; };
  const shown = out.map((r, y) => r.map((ch, x) => (ch === '#' ? (near(x, y) ? '#' : '-') : ch)));
  // trim empty rows and columns
  let lines2 = shown.map((r) => r.join('')).filter((r) => /[^-]/.test(r));
  let lo = Math.min(...lines2.map((r) => r.search(/[^-]/))), hi = Math.max(...lines2.map((r) => r.length - [...r].reverse().join('').search(/[^-]/)));
  return lines2.map((r) => r.slice(lo, hi).replace(/-/g, ' ').replace(/\s+$/, ''));
}

const tiers = {
  starter: { blocks: [[2, 2]], boxes: [2], want: 60 },
  easy: { blocks: [[2, 2], [3, 2], [2, 3]], boxes: [3], want: 60 },
  medium: { blocks: [[3, 2], [2, 3], [3, 3]], boxes: [3, 4], want: 60 },
  hard: { blocks: [[3, 3], [4, 2], [2, 4], [4, 3], [3, 4]], boxes: [4, 5], want: 60 },
};
const tier = process.argv[3] || 'easy', T = tiers[tier], found = [];
for (let tries = 0; tries < 6000 && found.length < T.want; tries++) {
  const [bw, bh] = pick(T.blocks), g = room(bw, bh), reg = analyse(g);
  if (!reg) continue;
  const area = (bw * 3) * (bh * 3);
  if (reg.length < area * 0.5 || reg.length > area * 0.85 || tooOpen(g)) continue;
  const nb = pick(T.boxes);
  const cells = reg.map(([x, y]) => y * g[0].length + x), goals = [];
  while (goals.length < nb) { const c = pick(cells); if (!goals.includes(c)) goals.push(c); }
  const res = search(g, goals, 700000);
  if (!res) continue;
  const L = lines(res), [boxes, , k] = res.best, st = res.states.get(k);
  const onGoal = boxes.filter((b) => goals.includes(b)).length;
  if (onGoal > (nb >= 4 ? 1 : 0)) continue;
  const score = L.pushes + L.runs * 3 + L.changes * 4;
  found.push({ score, ...L, nb, size: `${g[0].length}x${g.length}`, map: render(g, boxes, goals, L.keeper), states: res.states.size });
  process.stderr.write(`\r${tier}: ${found.length} found, try ${tries}`);
}
found.sort((a, b) => b.score - a.score);
console.log(JSON.stringify(found));
