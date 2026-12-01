/* Star Catcher — an example OpenPlay game pack. Catch stars, dodge meteors.
 * It shows the main parts of the pack API: OpenPlay.canvas(), OpenPlay.loop(), OpenPlay.keys,
 * OpenPlay.options, OpenPlay.random, OpenPlay.sound(), OpenPlay.save()/load() and OpenPlay.end(). */
OpenPlay.ready(async (op) => {
  const view = op.canvas();
  const ctx = view.ctx;
  const pace = { calm: 0.75, normal: 1, wild: 1.35 }[op.options.pace] || 1;
  const rnd = op.random;
  const best = (await op.load('best')) || 0;

  const state = { x: 0.5, lives: op.options.lives || 3, score: 0, streak: 0, t: 0, spawn: 0, items: [], sparks: [], over: false, paused: false, best, flash: 0 };
  const stars = Array.from({ length: 90 }, () => ({ x: rnd(), y: rnd(), r: 0.3 + rnd() * 1.3, tw: rnd() * 6 }));

  // touch: drag anywhere to move the basket
  let drag = null;
  view.canvas.addEventListener('pointerdown', (e) => { drag = e.clientX; view.canvas.setPointerCapture(e.pointerId); });
  view.canvas.addEventListener('pointermove', (e) => { if (drag !== null) { state.x += (e.clientX - drag) / view.width; drag = e.clientX; } });
  view.canvas.addEventListener('pointerup', () => { drag = null; });
  addEventListener('keydown', (e) => { if (e.key === 'p' || e.key === 'P') state.paused = !state.paused; });
  op.on('pause', () => { state.paused = true; });

  function spawn() {
    const r = rnd(), kind = r < 0.06 ? 'comet' : r < 0.06 + Math.min(0.42, 0.16 + state.t / 240) ? 'meteor' : 'star';
    state.items.push({ kind, x: 0.06 + rnd() * 0.88, y: -0.05, vy: (0.22 + rnd() * 0.12 + state.t / 400) * pace * (kind === 'comet' ? 1.5 : 1), spin: rnd() * 6, wob: rnd() * 6 });
  }
  function burst(x, y, col, n) { for (let i = 0; i < n; i++) { const a = rnd() * Math.PI * 2, s = 40 + rnd() * 160; state.sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, t: 0.7, col }); } }

  function starPath(x, y, r, spin) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = spin + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.sin(a) * rr, y - Math.cos(a) * rr); }
    ctx.closePath();
  }

  op.loop((dt) => {
    const W = view.width, H = view.height, s = Math.min(W, H);
    if (!state.over && !state.paused) {
      state.t += dt;
      const dir = (op.keys.has('ArrowRight') || op.keys.has('d') ? 1 : 0) - (op.keys.has('ArrowLeft') || op.keys.has('a') ? 1 : 0);
      state.x = Math.max(0.07, Math.min(0.93, state.x + dir * dt * 0.9));
      state.spawn -= dt;
      if (state.spawn <= 0) { spawn(); state.spawn = Math.max(0.28, 0.9 - state.t / 90) / pace; }
      const bx = state.x * W, by = H - s * 0.09, bw = s * 0.16;
      for (const it of state.items) {
        it.y += it.vy * dt; it.spin += dt * 2;
        const x = it.x * W, y = it.y * H;
        if (!it.done && y > by - s * 0.02 && y < by + s * 0.04 && Math.abs(x - bx) < bw / 2) {
          it.done = true;
          if (it.kind === 'meteor') { state.lives--; state.streak = 0; state.flash = 0.4; op.sound('boom', 0.8); burst(x, y, '#ff7b72', 30); if (state.lives <= 0) finish(); }
          else { state.streak++; const mult = 1 + Math.floor(state.streak / 10); state.score += (it.kind === 'comet' ? 50 : 10) * mult; op.sound(it.kind === 'comet' ? 'power' : 'coin', 0.6); burst(x, y, it.kind === 'comet' ? '#79c0ff' : '#ffd166', 16); }
        }
        if (!it.done && it.y > 1.05) { it.done = true; if (it.kind !== 'meteor') state.streak = 0; }
      }
      state.items = state.items.filter((it) => !it.done);
    }
    for (const p of state.sparks) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; }
    state.sparks = state.sparks.filter((p) => p.t > 0);
    state.flash = Math.max(0, state.flash - dt);
    draw(W, H, s);
  });

  function draw(W, H, s) {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#060b1a'); sky.addColorStop(1, '#22174a');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    for (const st of stars) { ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(state.t * 1.5 + st.tw)); ctx.fillStyle = '#fff'; ctx.fillRect(st.x * W, st.y * H * 0.9, st.r, st.r); }
    ctx.globalAlpha = 1;
    // hills
    ctx.fillStyle = '#120d2a'; ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 20) ctx.lineTo(x, H - s * 0.05 - Math.sin(x / 90) * s * 0.02);
    ctx.lineTo(W, H); ctx.fill();
    for (const it of state.items) {
      const x = it.x * W, y = it.y * H, r = s * (it.kind === 'comet' ? 0.028 : 0.032);
      if (it.kind === 'meteor') {
        const g = ctx.createLinearGradient(x, y - r * 4, x, y); g.addColorStop(0, 'rgba(255,123,114,0)'); g.addColorStop(1, 'rgba(255,123,114,.6)');
        ctx.fillStyle = g; ctx.fillRect(x - r * 0.5, y - r * 4, r, r * 4);
        ctx.fillStyle = '#8b3a2f'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
        ctx.fillStyle = '#c4553f'; ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.35, 0, 7); ctx.fill();
      } else {
        if (it.kind === 'comet') { ctx.fillStyle = 'rgba(121,192,255,.25)'; ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x, y - r * 6); ctx.lineTo(x + r, y); ctx.fill(); }
        ctx.shadowColor = it.kind === 'comet' ? '#79c0ff' : '#ffd166'; ctx.shadowBlur = r;
        ctx.fillStyle = it.kind === 'comet' ? '#a5d6ff' : '#ffd166'; starPath(x, y, r, it.spin); ctx.fill();
        ctx.shadowBlur = 0;
      }
    }
    // the basket
    const bx = state.x * W, by = H - s * 0.09, bw = s * 0.16, bh = s * 0.06;
    ctx.fillStyle = '#c27c3a'; ctx.beginPath(); ctx.moveTo(bx - bw / 2, by); ctx.lineTo(bx + bw / 2, by); ctx.lineTo(bx + bw * 0.38, by + bh); ctx.lineTo(bx - bw * 0.38, by + bh); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#8a5326'; ctx.lineWidth = 2;
    for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(bx - bw * (0.5 - i * 0.04), by + (bh * i) / 3); ctx.lineTo(bx + bw * (0.5 - i * 0.04), by + (bh * i) / 3); ctx.stroke(); }
    ctx.strokeStyle = '#f0b060'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(bx - bw / 2, by); ctx.lineTo(bx + bw / 2, by); ctx.stroke();
    for (const p of state.sparks) { ctx.globalAlpha = Math.max(0, p.t / 0.7); ctx.fillStyle = p.col; ctx.fillRect(p.x, p.y, 3, 3); }
    ctx.globalAlpha = 1;
    if (state.flash > 0) { ctx.fillStyle = `rgba(255,80,60,${state.flash})`; ctx.fillRect(0, 0, W, H); }
    // score line
    ctx.font = `800 ${Math.round(s * 0.045)}px ui-monospace, monospace`; ctx.textBaseline = 'top'; ctx.fillStyle = '#e6edf3';
    ctx.textAlign = 'left'; ctx.fillText(`★ ${state.score}`, 14, 12);
    ctx.textAlign = 'right'; ctx.fillStyle = '#ff7b72'; ctx.fillText('♥'.repeat(Math.max(0, state.lives)), W - 14, 12);
    ctx.textAlign = 'center'; ctx.fillStyle = '#8b949e'; ctx.font = `600 ${Math.round(s * 0.028)}px ui-monospace, monospace`;
    const mult = 1 + Math.floor(state.streak / 10);
    ctx.fillText(state.paused && !state.over ? 'Paused — press P' : `streak ${state.streak}${mult > 1 ? ` · ×${mult}` : ''} · best ${Math.max(state.best, state.score)}`, W / 2, 14);
  }

  function finish() {
    state.over = true;
    const record = state.score > state.best;
    if (record) op.save('best', state.score);
    op.sound(record ? 'win' : 'lose');
    op.end({ score: state.score, text: record ? `A new best: ${state.score} points!` : `${state.score} points — your best is ${state.best}.` });
  }
});
