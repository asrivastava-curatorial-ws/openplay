/* Lights Out — an example OpenPlay game pack made with HTML elements rather than a canvas. */
OpenPlay.ready((op) => {
  const n = Number(op.options.size) || 5, rnd = op.random;
  const style = document.createElement('style');
  style.textContent = `
    .lo { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; padding: 12px; box-sizing: border-box; }
    .lo-grid { display: grid; gap: 8px; width: min(92vw, 70vh, 520px); aspect-ratio: 1; grid-template-columns: repeat(${n}, 1fr); }
    .lo-cell { border: 1px solid var(--bd); border-radius: 10px; background: var(--bg3); cursor: pointer; transition: background .15s, box-shadow .15s, transform .08s; padding: 0; }
    .lo-cell:active { transform: scale(.94); }
    .lo-cell.on { background: radial-gradient(circle at 50% 40%, #fff3b0, #e3b341 60%, #b07d12); box-shadow: 0 0 18px #e3b34188; border-color: #f2cc60; }
    .lo-cell.hint { outline: 3px dashed var(--ac); outline-offset: -6px; }
    .lo-bar { display: flex; gap: 16px; align-items: center; color: var(--mu); }
    .lo-bar b { color: var(--fg); }
    .lo-btn { font: inherit; color: var(--fg); background: var(--bg2); border: 1px solid var(--bd); border-radius: 8px; padding: 6px 12px; cursor: pointer; }
  `;
  document.head.appendChild(style);

  const root = document.createElement('div'); root.className = 'lo';
  const bar = document.createElement('div'); bar.className = 'lo-bar';
  const grid = document.createElement('div'); grid.className = 'lo-grid';
  root.append(bar, grid); op.root.appendChild(root);

  const on = new Array(n * n).fill(false);
  let moves = 0, done = false, hint = -1;
  const flip = (i) => { const x = i % n, y = (i / n) | 0; for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < n && yy < n) on[yy * n + xx] = !on[yy * n + xx]; } };
  // a puzzle made by pressing random lights from all-off, so it can always be solved
  do { for (let k = 0; k < n * 2; k++) flip(Math.floor(rnd() * n * n)); } while (!on.some(Boolean));

  /** one solution, by Gaussian elimination over GF(2) */
  function solve() {
    const N = n * n, rows = [];
    for (let i = 0; i < N; i++) { const r = new Array(N + 1).fill(0); const x = i % n, y = (i / n) | 0; for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < n && yy < n) r[yy * n + xx] = 1; } r[N] = on[i] ? 1 : 0; rows.push(r); }
    let row = 0; const piv = [];
    for (let c = 0; c < N && row < N; c++) {
      let p = row; while (p < N && !rows[p][c]) p++;
      if (p === N) continue;
      [rows[p], rows[row]] = [rows[row], rows[p]];
      for (let r = 0; r < N; r++) if (r !== row && rows[r][c]) for (let k = c; k <= N; k++) rows[r][k] ^= rows[row][k];
      piv.push(c); row++;
    }
    const press = new Array(N).fill(0);
    piv.forEach((c, r) => { press[c] = rows[r][N]; });
    return press;
  }

  const cells = on.map((_, i) => {
    const b = document.createElement('button'); b.className = 'lo-cell'; b.setAttribute('aria-label', `Light ${i + 1}`);
    b.onclick = () => {
      if (done) return;
      flip(i); moves++; hint = -1; op.sound('click', 0.6); paint();
      if (!on.some(Boolean)) { done = true; op.sound('win'); op.end({ won: true, score: moves, lowIsBetter: true, text: `All lights out in ${moves} press${moves === 1 ? '' : 'es'}.` }); }
    };
    grid.appendChild(b); return b;
  });
  function paint() {
    cells.forEach((b, i) => { b.classList.toggle('on', on[i]); b.classList.toggle('hint', i === hint); });
    const lit = on.filter(Boolean).length;
    bar.innerHTML = `<span>Presses <b>${moves}</b></span><span>Lights on <b>${lit}</b></span>`;
    if (op.options.hints) {
      const h = document.createElement('button'); h.className = 'lo-btn'; h.textContent = 'Hint';
      h.onclick = () => { const s = solve(); hint = s.indexOf(1); op.sound('chime', 0.5); paint(); };
      bar.appendChild(h);
    }
  }
  paint();
});
