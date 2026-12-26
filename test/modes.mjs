import * as P from '../site/js/physics.js';
import * as Ru from '../site/js/rules.js';
import { chooseShot } from '../site/js/ai.js';
for (const mode of Ru.RULED) {
  const m = Ru.newMatch(mode, 15), balls = Ru.rack(mode); let shots = 0, fouls = 0;
  while (m.winner == null && shots < 400) {
    const s = await chooseShot(m, balls, 'expert', async () => {}); const t = Ru.legalTargets(m, balls).map(b => b.n);
    P.strike(balls[0], s.angle, s.speed, s.side, s.top); const r = Ru.judge(m, balls, P.simulate(balls), t); shots++; if (r.foul) fouls++;
  }
  console.log(m.winner != null ? 'PASS' : 'FAIL', mode, shots, 'shots', fouls, 'fouls', m.scores.join('-'));
}
