/** Brick Blitz: boards, capsules, explosions and a paddle bot. */
import { describe, expect, it } from 'vitest';
import { BOARDS, rowsOf } from '../src/games/brick-blitz/boards';
import { BALL_R, MAX_SPEED, MIN_SPEED, POWERS, PY, applyPower, breakable, brickPoints, fire, newGame, step, type Game, type PowerK } from '../src/games/brick-blitz/engine';

const DT = 1 / 60;
/** keep the paddle under the lowest falling ball, dodge red capsules, catch the rest */
function play(g: Game) {
  const down = g.balls.filter((b) => b.stuck === null && b.vy > 0).sort((a, b) => b.y - a.y)[0] ?? g.balls[0];
  let px = down ? down.x + Math.sin(g.t * 1.7) * 14 : g.px;
  if (g.balls.some((b) => b.stuck !== null)) fire(g);
  if (down && down.y < PY - 160) { const cap = g.caps.find((c) => POWERS[c.k].cls !== 'red' && c.y > PY - 80); if (cap) px = cap.x; }
  step(g, DT, { px });
}
describe('brick blitz boards', () => {
  it('every board is 14 bricks wide and has plenty to break', () => {
    for (const b of BOARDS) {
      const rows = rowsOf(b);
      for (const r of rows) expect(r.length).toBe(14);
      const n = rows.join('').replace(/[.#]/g, '').length;
      expect(n, b.name).toBeGreaterThanOrEqual(20);
    }
  });
  it('a steady player clears the first boards', () => {
    const g = newGame(7); g.lives = 9;
    let t = 0;
    while (g.board < 3 && !g.over && t < 60 * 60 * 12) { play(g); t++; }
    expect(g.over).toBe(false);
    expect(g.board).toBeGreaterThanOrEqual(3);
    expect(g.score).toBeGreaterThan(1000);
  });
});
describe('brick blitz capsules', () => {
  const fresh = (board = 0) => { const g = newGame(3, board); fire(g); step(g, DT, {}); return g; };
  it('paddle and ball sizes, speeds, lives', () => {
    const g = fresh();
    applyPower(g, 'expand'); expect(g.psize).toBe(3);
    applyPower(g, 'superShrink'); expect(g.psize).toBe(0);
    applyPower(g, 'mega'); expect(g.bsize).toBe(2);
    applyPower(g, 'fire'); applyPower(g, 'shrinkBall'); expect(g.bsize).toBe(1); expect(g.fire).toBe(false);
    applyPower(g, 'fast'); expect(g.speed).toBe(MAX_SPEED);
    applyPower(g, 'thru'); applyPower(g, 'slow'); expect(g.speed).toBe(MIN_SPEED); expect(g.thru).toBe(false);
    const lives = g.lives; applyPower(g, 'life'); expect(g.lives).toBe(lives + 1);
    applyPower(g, 'kill'); expect(g.lives).toBe(lives);
  });
  it('split doubles the balls and eight ball makes eight', () => {
    const g = fresh();
    applyPower(g, 'split'); expect(g.balls.length).toBe(2);
    const h = fresh(); applyPower(h, 'eight'); expect(h.balls.length).toBe(8);
  });
  it('zap turns steel, silver and invisible bricks into plain ones', () => {
    const g = fresh(BOARDS.findIndex((b) => b.name === 'Last Stand'));
    expect(g.bricks.some((b) => b.k === 'steel')).toBe(true);
    applyPower(g, 'zap');
    expect(g.bricks.every((b) => b.k === 'plain' || b.k === 'boom')).toBe(true);
  });
  it('set off exploding blows up every explosive brick and its neighbours', () => {
    const g = fresh(BOARDS.findIndex((b) => b.name === 'Chain Reaction'));
    const before = g.bricks.length;
    const board = g.board;
    applyPower(g, 'setoff');
    expect(g.bricks.some((b) => b.k === 'boom')).toBe(false);
    expect(g.bricks.length).toBeLessThan(before - 20);
    // on this board the blasts reach every brick, so the next board comes up
    for (let k = 0; k < 30; k++) step(g, DT, {});
    expect(g.board).toBe(board + 1);
  });
  it('thru brick clears unbreakable bricks', () => {
    const g = fresh(BOARDS.findIndex((b) => b.name === 'Steel Gates'));
    applyPower(g, 'thru');
    const steel = () => g.bricks.filter((b) => b.k === 'steel').length, s0 = steel();
    const b = g.balls[0]; b.x = 22; b.y = 200; b.vx = 0; b.vy = -1;
    for (let k = 0; k < 40; k++) step(g, DT, {});
    expect(steel()).toBeLessThan(s0);
  });
  it('level warp moves to the next board and grab holds the ball', () => {
    const g = fresh(); applyPower(g, 'warp'); expect(g.board).toBe(1);
    applyPower(g, 'grab'); fire(g);
    let caught = false;
    for (let k = 0; k < 600 && !caught; k++) { play(g); caught = g.balls.some((b) => b.stuck !== null); }
    expect(caught).toBe(true);
  });
  it('scores grow with speed and smaller sizes, up to 40', () => {
    const g = fresh();
    const base = brickPoints(g);
    g.speed = MAX_SPEED; g.bsize = 0; g.psize = 0;
    expect(brickPoints(g)).toBe(40);
    expect(base).toBeLessThan(15);
    expect(BALL_R[0]).toBeLessThan(BALL_R[1]);
    expect(breakable(g)).toBe(true);
  });
  it('every capsule can be applied without breaking the game', () => {
    for (const k of Object.keys(POWERS) as PowerK[]) {
      const g = fresh(5); applyPower(g, k);
      for (let t = 0; t < 120; t++) play(g);
      for (const b of g.balls) expect(Number.isFinite(b.x + b.y)).toBe(true);
    }
  });
});
