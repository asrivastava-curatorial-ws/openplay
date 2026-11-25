// Generates the Traffic Jam levels. Each car park is searched breadth-first over every position its cars
// can reach, measured from the positions where the auto-rickshaw stands at the gate; the start furthest
// from a way out is the puzzle, and its distance the fewest moves (a slide of any length is one move).
// Car parks are improved by hill-climbing: move, add or remove a car and keep the change if the puzzle
// gets no easier, so the search climbs towards hard ones and passes every difficulty on the way.
// Usage: node scripts/gen-traffic.mjs [seed] [iterations] > /tmp/traffic.json
const N = 6, ROW = 2;
let S = +(process.argv[2] ?? 1) >>> 0;
const ITER = +(process.argv[3] ?? 3000);
const rnd = () => { let t = (S = (S + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const P5 = [1]; for (let i = 1; i < 15; i++) P5.push(P5[i - 1] * 5);

/** a car: f = its row (sideways) or column (up and down), len 2 or 3, h sideways; p its place along */
function grid(cars) {
  const g = new Int8Array(N * N).fill(-1);
  for (let i = 0; i < cars.length; i++) { const c = cars[i]; for (let k = 0; k < c.len; k++) { const j = c.h ? c.f * N + c.p + k : (c.p + k) * N + c.f; if (g[j] >= 0) return null; g[j] = i; } }
  return g;
}
const encode = (cars, pos) => { let s = 0; for (let i = 0; i < cars.length; i++) s += pos[i] * P5[i]; return s; };
function evaluate(cars) {
  const n = cars.length, pos = new Int8Array(n), g = new Int8Array(N * N);
  const decode = (s) => { for (let i = 0; i < n; i++) { pos[i] = s % 5; s = (s - pos[i]) / 5; } };
  const fill = () => { g.fill(-1); for (let i = 0; i < n; i++) { const c = cars[i]; for (let k = 0; k < c.len; k++) g[c.h ? c.f * N + pos[i] + k : (pos[i] + k) * N + c.f] = i; } };
  const next = (s, out) => {
    decode(s); fill(); out.length = 0;
    for (let i = 0; i < n; i++) {
      const c = cars[i], base = s - pos[i] * P5[i], at = (q) => (c.h ? c.f * N + q : q * N + c.f);
      for (let q = pos[i] - 1; q >= 0 && g[at(q)] < 0; q--) out.push(base + q * P5[i]);
      for (let q = pos[i] + c.len; q < N && g[at(q)] < 0; q++) out.push(base + (q - c.len + 1) * P5[i]);
    }
    return out;
  };
  const start = encode(cars, cars.map((c) => c.p));
  // everything reachable
  const seen = new Set([start]), q = [start], tmp = [];
  for (let k = 0; k < q.length; k++) { if (q.length > 300000) return null; for (const t of next(q[k], tmp)) if (!seen.has(t)) { seen.add(t); q.push(t); } }
  // distances back from every way out
  const dist = new Map(), q2 = [];
  for (const s of q) if (s % 5 === N - 2) { dist.set(s, 0); q2.push(s); }
  if (!q2.length) return null;
  let far = q2[0], fd = 0;
  for (let k = 0; k < q2.length; k++) {
    const d = dist.get(q2[k]);
    if (d > fd) { fd = d; far = q2[k]; }
    for (const t of next(q2[k], tmp)) if (!dist.has(t)) { dist.set(t, d + 1); q2.push(t); }
  }
  decode(far);
  return { moves: fd, pos: [...pos], states: seen.size };
}
function randomCar(cars) {
  for (let tries = 0; tries < 60; tries++) {
    const h = rnd() < 0.5, len = rnd() < 0.3 ? 3 : 2, f = Math.floor(rnd() * N), p = Math.floor(rnd() * (N - len + 1));
    if (h && f === ROW) continue;
    const c = { f, len, h, p }, all = [...cars, c];
    if (grid(all)) return c;
  }
  return null;
}
function randomBoard() {
  const cars = [{ f: ROW, len: 2, h: true, p: Math.floor(rnd() * 3) }];
  const n = 8 + Math.floor(rnd() * 5);
  while (cars.length < n) { const c = randomCar(cars); if (!c) break; cars.push(c); }
  return cars;
}
function mutate(cars) {
  const out = cars.map((c) => ({ ...c })), r = rnd();
  if (r < 0.5 && out.length > 2) { out.splice(1 + Math.floor(rnd() * (out.length - 1)), 1); const c = randomCar(out); if (c) out.push(c); }
  else if (r < 0.75 && out.length < 14) { const c = randomCar(out); if (c) out.push(c); }
  else if (out.length > 6) out.splice(1 + Math.floor(rnd() * (out.length - 1)), 1);
  return out;
}
/** 36 letters: A the rickshaw, B… the others in reading order, o empty */
function letters(cars, pos) {
  const g = grid(cars.map((c, i) => ({ ...c, p: pos[i] }))), names = new Map([[0, 'A']]);
  let nx = 66;
  return [...g].map((c) => (c < 0 ? 'o' : names.get(c) ?? (names.set(c, String.fromCharCode(nx++)), names.get(c)))).join('');
}
const found = new Map();
let cur = randomBoard(), curR = evaluate(cur);
while (!curR) { cur = randomBoard(); curR = evaluate(cur); }
for (let it = 0; it < ITER; it++) {
  const cand = rnd() < 0.03 ? randomBoard() : mutate(cur), r = evaluate(cand);
  if (!r) continue;
  if (r.moves >= 3) { const s = letters(cand, r.pos); if (!found.has(s)) found.set(s, { board: s, moves: r.moves, cars: cand.length, states: r.states }); }
  // keep it if it's no easier (and now and then even if it is, to get out of a rut)
  if (r.moves >= curR.moves || rnd() < 0.02) { cur = cand.map((c, i) => ({ ...c, p: r.pos[i] })); curR = r; }
  if (it % 100 === 0) process.stderr.write(`\r${it}: now ${curR.moves}, best ${Math.max(...[...found.values()].map((o) => o.moves))}, found ${found.size}   `);
}
console.log(JSON.stringify([...found.values()].sort((a, b) => a.moves - b.moves)));
