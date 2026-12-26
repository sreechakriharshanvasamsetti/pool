import * as P from '../site/js/physics.js';
import { CHALLENGES, goalMet } from '../site/js/data.js';
for (const c of CHALLENGES) {
  let n = 0, tried = 0, ex;
  const start = Date.now();
  while (Date.now() - start < 6000 && n < 25) {
    const balls = c.balls.map(b => P.makeBall(...b));
    const a = Math.random() * 6.2832, v = 0.8 + Math.random() * 5, top = [0, -0.6, 0.6][tried % 3];
    P.strike(balls[0], a, v, 0, top); const ev = P.simulate(balls); tried++;
    if (goalMet(c.goal, ev) && (!c.goal.leftHalf || balls[0].x < 0)) { n++; ex = [a.toFixed(3), v.toFixed(2), top]; }
  }
  console.log(c.name, n, '/', tried, ex || 'UNSOLVED');
}
