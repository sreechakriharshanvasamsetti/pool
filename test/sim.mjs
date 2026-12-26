import * as P from '../site/js/physics.js';
import * as Ru from '../site/js/rules.js';
import { chooseShot } from '../site/js/ai.js';
const ok = (c, m) => console.log(c ? 'PASS' : 'FAIL', m);
let b = [P.makeBall(0,-0.5,0)]; P.strike(b[0],0,2.5,0,-0.8); b.push(P.makeBall(1,0,0)); P.simulate(b);
ok(b[0].x < -0.05, 'draw comes back ' + b[0].x.toFixed(2));
b=[P.makeBall(0,-0.5,0),P.makeBall(1,0,0)]; P.strike(b[0],0,1.5,0,0.8); P.simulate(b); ok(b[0].x>0.1,'follow goes forward '+b[0].x.toFixed(2));
b=[P.makeBall(0,0.3,0)]; P.strike(b[0],0,2,1,0); P.simulate(b,1.0); ok(b[0].z>0.02,'right english rebounds right z='+b[0].z.toFixed(2));
// random stress: no escape, no overlap, always stops
let worst=0, escaped=0, stuck=0;
for (let k=0;k<150;k++){ const balls=Ru.rack('8ball'); P.strike(balls[0],(Math.random()-.5)*(k%2?6.28:.1),8,Math.random()-.5,Math.random()-.5);
  const ev=P.newEvents(); let i=0; for(;i<40000;i++){P.step(balls,ev,i*P.DT); if(i%200==0){for(const a of balls){if(a.potted)continue; if(Math.abs(a.x)>P.HX+.06||Math.abs(a.z)>P.HZ+.07)escaped++; for(const c of balls){if(c!==a&&!c.potted) worst=Math.max(worst,2*P.R-Math.hypot(a.x-c.x,a.z-c.z));}} if(!P.moving(balls))break;}} if(i>=40000)stuck++; }
ok(!escaped,'no escapes'); ok(!stuck,'all shots stop'); ok(worst<0.006,'max overlap mm '+(worst*1000).toFixed(2));
for (const mode of ['8ball','9ball','straight']) for (const lv of ['expert','medium']) {
  const m=Ru.newMatch(mode,15), balls=Ru.rack(mode); let shots=0,fouls=0,t0=Date.now();
  while(m.winner==null&&shots<200){ const s=await chooseShot(m,balls,lv,async()=>{}); const t=Ru.legalTargets(m,balls).map(b=>b.n);
    P.strike(balls[0],s.angle,s.speed,s.side,s.top); const ev=P.simulate(balls); const r=Ru.judge(m,balls,ev,t); shots++; if(r.foul)fouls++; }
  ok(m.winner!=null,`${mode} ${lv}: ${shots} shots, ${fouls} fouls, ${((Date.now()-t0)/shots).toFixed(0)}ms/shot`);
}
